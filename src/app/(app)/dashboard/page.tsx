import Link from "next/link";
import { db } from "@/lib/db";
import { TodayList } from "@/components/today-list";
import { requireActor } from "@/lib/auth";
import { nextDueDate } from "@/lib/billing";
import { addDays, diffDays, monthRange, periodKey, today } from "@/lib/dates";
import { fmtDate, fmtPeriod, methodText, reminderLink, rupees } from "@/lib/format";
import { syncRentCharges, tenantBalances } from "@/lib/ledger";
import { payTokens } from "@/lib/paylink";
import { payLinksOn } from "@/lib/pay-mode";
import { appOrigin } from "@/lib/url";
import { getT } from "@/lib/i18n/server";
import { asLang } from "@/lib/i18n";
import { moneyOverview, bedsView } from "@/lib/money";
import { QuickCollect } from "@/components/quick-collect";
import { Icon } from "@/components/nav";
import { navIcon } from "@/lib/nav-items";
import { Badge, Card, EmptyState, PageHeader, Section, Tile } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const sp = await searchParams;
  const { owner, role, staff } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const asOf = today();
  const month = periodKey(asOf);
  const range = monthRange(month)!;
  await syncRentCharges(owner.id);

  const [properties, tenants, balances, monthPayments, monthExpenses] = await Promise.all([
    db.property.findMany({
      where: { ownerId: owner.id },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
    db.tenant.findMany({
      where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      include: { property: true, bed: { include: { room: true } } },
    }),
    tenantBalances(owner.id),
    db.payment.aggregate({
      where: { tenant: { ownerId: owner.id }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } },
      _sum: { amount: true },
    }),
    db.expense.aggregate({
      where: { ownerId: owner.id, spentOn: { gte: range.start, lt: range.end } },
      _sum: { amount: true },
    }),
  ]);

  // Every money number comes from lib/money, so the page behind each tile adds up to it.
  const m = isOwner ? await moneyOverview(owner.id, asOf) : null;
  const beds = m?.beds ?? (await bedsView(owner.id));
  // The few things the owner should do first today, each one a link to where to do it.
  const prios: { href: string; text: string }[] = [];
  if (m) {
    if (m.brief.overdue) prios.push({ href: "/money/dues", text: t("mnPrioDues", { n: m.brief.overdue, amt: rupees(m.brief.overdueAmount) }) });
    if (m.brief.moveOuts.length) prios.push({ href: "/tenants", text: t("mnPrioMoveOut", { n: m.brief.moveOuts.length }) });
    if (m.brief.stale.length) prios.push({ href: "/complaints", text: t("mnPrioStale", { n: m.brief.stale.length }) });
    if (m.brief.newLeads) prios.push({ href: "/leads", text: t("mnPrioLeads", { n: m.brief.newLeads }) });
    const old = m.held.find((h) => h.oldestDays >= 3);
    if (old) prios.push({ href: "/money/caretaker", text: t("mnPrioCash", { name: old.name.split(" ")[0], amt: rupees(old.amount), n: old.oldestDays }) });
  }
  const todayClose = isOwner ? await db.dayClose.findUnique({ where: { ownerId_day: { ownerId: owner.id, day: asOf } } }) : null;
  const totalBeds = beds.total;
  const occupied = beds.occupied;
  const occupancy = beds.occupancy;
    const collected = monthPayments._sum.amount ?? 0;
  const expected = tenants.reduce((n, x) => n + x.monthlyRent, 0);
  const recent = isOwner
    ? await db.payment.findMany({
        where: { tenant: { ownerId: owner.id }, amount: { gt: 0 } },
        orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
        take: 5,
        include: { tenant: { select: { id: true, name: true } } },
      })
    : [];
  const spent = monthExpenses._sum.amount ?? 0;

  // Dues include tenants who already moved out but still owe money.
  const allTenants = await db.tenant.findMany({
    where: { ownerId: owner.id, id: { in: [...balances.values()].filter((b) => b.outstanding > 0).map((b) => b.tenantId) } },
    include: { property: true, bed: { include: { room: true } } },
  });
  const dues = allTenants
    .map((t) => ({ t, b: balances.get(t.id)! }))
    .sort((a, b) => b.b.overdueDays - a.b.overdueDays || b.b.outstanding - a.b.outstanding);
  const tokens = payLinksOn(owner) ? await payTokens(owner.id, dues.map((d) => d.t.id)) : new Map<string, string>();
  const origin = await appOrigin();
  const totalDues = dues.reduce((s, d) => s + d.b.outstanding, 0);

  const upcoming = tenants
    .filter((t) => t.status === "ACTIVE")
    .map((t) => ({ t, due: nextDueDate({ moveIn: t.moveInDate, dueDay: t.rentDueDay, asOf }) }))
    .filter((x) => x.due <= addDays(asOf, 7))
    .sort((a, b) => a.due.getTime() - b.due.getTime());

  const leaving = tenants
    .filter((t) => t.status === "NOTICE" && t.moveOutDate)
    .sort((a, b) => a.moveOutDate!.getTime() - b.moveOutDate!.getTime());

  const bedText = (t: (typeof tenants)[number]) =>
    `${t.property.name}${t.bed ? ` · ${t.bed.room.number}${t.bed.label}` : ""}`;


  if (properties.length === 0) {
    return (
      <>
        <PageHeader title={t("welcome", { name: owner.name.split(" ")[0] })} subtitle={t("setupFirst")} />
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["1", t("step1Title"), t("step1Body"), "/properties"],
            ["2", t("step2Title"), t("step2Body"), "/properties"],
            ["3", t("step3Title"), t("step3Body"), "/tenants/new"],
          ].map(([n, title, body, href]) => (
            <Link key={n} href={href} className="card block p-5 hover:border-brand-200">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-marigold-100 text-sm font-bold text-marigold-700">
                {n}
              </span>
              <p className="mt-3 font-semibold text-brand-900">{title}</p>
              <p className="mt-1 text-sm text-muted">{body}</p>
            </Link>
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      {sp.denied && (
        <p role="alert" className="mb-4 rounded-lg bg-marigold-100 px-4 py-2.5 text-sm text-marigold-700">
          {t("deniedBanner")}
        </p>
      )}
      <PageHeader
        title={t("greeting", { name: (isOwner ? owner.name : (staff?.name ?? owner.name)).split(" ")[0] })}
        subtitle={t("howLook", { date: fmtDate(asOf, lang) })}
      />
      {/* Every number is a link to the rows behind it; tiles carry numbers only, the unit is in the label. */}
      {m ? (
        <div className="mb-4 space-y-3 sm:mb-6" data-testid="kpis">
          <Section title={t("mnBriefTitle")}>
            <div className="grid gap-3 lg:grid-cols-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:col-span-2 lg:grid-cols-5" data-testid="briefing-tiles">
                <Tile dense tone={m.brief.overdue ? "warn" : "good"} href="/money/dues" label={t("mnBOverdue")} value={`${m.brief.overdue}`} />
                <Tile dense tone={m.brief.newLeads ? "warn" : "plain"} href="/leads" label={t("mnBLeads")} value={`${m.brief.newLeads}`} />
                <Tile dense tone={m.brief.moveOuts.length ? "warn" : "plain"} href="/tenants" label={t("mnBMoveOuts")} value={`${m.brief.moveOuts.length}`} />
                <Tile dense tone="plain" href="/complaints" label={t("mnBComplaints")} value={`${m.brief.complaints}`} />
                <Tile dense tone={m.brief.stale.length ? "red" : "plain"} href="/complaints" label={t("mnBStale")} value={`${m.brief.stale.length}`} />
              </div>
              <div data-testid="priorities">
                <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{t("mnPrioTitle")}</p>
                {prios.length === 0 ? (
                  <p className="text-sm font-semibold text-brand-700">{t("mnPrioNone")}</p>
                ) : (
                  <ol className="list-decimal space-y-1 pl-5 text-sm">
                    {prios.slice(0, 5).map((x) => (
                      <li key={x.href + x.text}>
                        <Link href={x.href} className="font-medium text-brand-900 hover:underline">{x.text}</Link>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </Section>
          <div className="grid gap-3 lg:grid-cols-3">
            <Section title={t("mnSecCollections")} className="lg:col-span-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="collections-tiles">
                <Tile dense tone="plain" href="/money/collected" label={t("mnTExpected")} value={rupees(m.expected)} />
                <Tile dense tone="brand" href="/money/collected" label={t("mnTReceived")} value={rupees(m.collected)} progress={m.expected ? Math.round((m.collected / m.expected) * 100) : 0} />
                <Tile dense tone={totalDues ? "warn" : "good"} href="/money/dues" label={t("pendingDues")} value={rupees(totalDues)} />
                <Tile dense tone={m.unmatched.total ? "warn" : "plain"} href="/money/unmatched" label={t("mnUnmatched")} value={rupees(m.unmatched.total)} />
                <Tile dense tone="plain" href="/money/expenses" label={t("expensesMonth")} value={rupees(m.spent)} />
                <Tile dense tone={m.profit < 0 ? "red" : "good"} href="/money/profit" label={t("mnProfit")} value={rupees(m.profit)} />
              </div>
            </Section>
            <Section title={t("mnSecCash")}>
              <div className="grid grid-cols-2 gap-2" data-testid="money-tiles">
                <Tile dense tone="good" href="/money/cash" label={t("mnCash")} value={rupees(m.cash.expected)} />
                <Tile dense tone={m.heldTotal && m.oldestHeldDays >= 7 ? "red" : m.heldTotal ? "warn" : "plain"} href="/money/caretaker" label={t("mnCaretaker")} value={rupees(m.heldTotal)} />
                <Tile dense tone="plain" href="/money/deposits" label={t("mnDeposits")} value={rupees(m.deposits.total)} />
                <Link href="/cashbook" data-testid="close-strip" className={`flex flex-col justify-center rounded-xl border p-2.5 text-xs font-semibold sm:p-3 ${todayClose ? "border-brand-100 bg-brand-50 text-brand-700" : "border-marigold-400/50 bg-marigold-100/70 text-marigold-700"}`}>
                  <span>{todayClose ? `✓ ${t("mnDayClosed")}` : t("mnDayNotClosed")}</span>
                  <span className="mt-1 underline">{todayClose ? t("cbTitle") : t("cbCloseBtn")}</span>
                </Link>
              </div>
            </Section>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <Section title={t("mnSecBeds")}>
              <div className="grid grid-cols-3 gap-2">
                <Tile dense tone="plain" href="/money/occupancy" label={t("mnTOccupancy")} value={`${occupancy}`} progress={occupancy} />
                <Tile dense tone="plain" href="/money/occupancy" label={t("mnTOccupied")} value={`${occupied}`} />
                <Tile dense tone={beds.vacant ? "warn" : "good"} href="/money/vacancy" label={t("mnTVacant")} value={`${beds.vacant}`} />
                <Tile dense tone={beds.vacant ? "warn" : "plain"} href="/money/vacancy" label={t("mnTVacCost")} value={rupees(beds.vacantRent)} />
                <Tile dense tone="plain" href="/money/vacancy" label={t("mnTAvgVac")} value={`${beds.avgVacantDays}`} />
                <Tile dense tone="plain" href="/money/food" label={t("mnTFood")} value={rupees(m.food.perHead)} />
              </div>
            </Section>
            <Section title={t("mnTLeak")} action={<Link href="/money/leakage" className="text-xs font-semibold text-brand-600 underline">{t("mnSeeAll")}</Link>}>
              <Link href="/money/leakage" className="block">
                <p className="text-2xl font-bold tracking-tight text-marigold-700" data-testid="leak-total">{rupees(m.leak.total)}</p>
              </Link>
              <ul className="mt-2 divide-y divide-line text-sm" data-testid="leak-lines">
                {[
                  [t("mnLeakRent"), m.leak.rent],
                  [t("mnLeakDeposit"), m.leak.deposit],
                  [t("mnLeakOther"), m.leak.other],
                  [t("mnTLeft"), m.leak.left],
                  [t("mnTBelow"), m.leak.discountTotal],
                ].map(([label, amt]) => (
                  <li key={String(label)} className="flex justify-between gap-2 py-1.5">
                    <span className="text-muted">{label}</span>
                    <span className="font-semibold">{rupees(Number(amt))}</span>
                  </li>
                ))}
              </ul>
            </Section>
            <Section title={t("mnSecProperties")} action={<Link href="/money/profitability" className="text-xs font-semibold text-brand-600 underline">{t("mnSeeAll")}</Link>}>
              <table className="w-full text-sm" data-testid="property-profit">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="pb-1 font-medium">{t("mnColProperty")}</th>
                    <th className="pb-1 text-right font-medium">{t("mnTOccupancy")}</th>
                    <th className="pb-1 text-right font-medium">{t("mnColProfit")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...m.profits.properties].sort((a, b) => b.profit - a.profit).map((p) => (
                    <tr key={p.id}>
                      <td className="max-w-0 truncate py-1.5 pr-2">
                        <Link href={`/properties/${p.id}`} className="hover:underline">{p.name}</Link>
                      </td>
                      <td className="py-1.5 text-right text-muted">{p.beds ? Math.round((p.occupied / p.beds) * 100) : 0}</td>
                      <td className={`py-1.5 text-right font-semibold ${p.profit < 0 ? "text-red-700" : "text-brand-700"}`}>{rupees(p.profit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>
          </div>
          <Section title={t("mnSecAutopilot")} action={<Link href="/money/autopilot" className="text-xs font-semibold text-brand-600 underline">{t("mnSeeAll")}</Link>}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="autopilot-tiles">
              <Tile dense tone="plain" href="/money/autopilot" label={t("mnTRemSent")} value={`${m.auto.remSent.length}`} />
              <Tile dense tone={m.auto.remFailed.length ? "warn" : "plain"} href="/money/autopilot" label={t("mnTRemFailed")} value={`${m.auto.remFailed.length}`} />
              <Tile dense tone="plain" href="/money/autopilot" label={t("mnTRcSent")} value={`${m.auto.rcSent.length}`} />
              <Tile dense tone={m.auto.rcFailed.length ? "warn" : "plain"} href="/money/autopilot" label={t("mnTRcFailed")} value={`${m.auto.rcFailed.length}`} />
              <Tile dense tone="plain" href="/money/autopilot" label={t("mnTPartial")} value={`${m.auto.partial.length}`} />
            </div>
          </Section>
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:mb-6" data-testid="kpis">
          <Tile dense href="/tenants?tab=dues" tone={totalDues ? "warn" : "good"} label={t("pendingDues")} value={rupees(totalDues)} />
          <Tile dense href="/properties" label={t("mnTOccupancy")} value={`${occupancy}`} progress={occupancy} />
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:mb-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TodayList ownerId={owner.id} isOwner={isOwner} staffId={staff?.id ?? null} autoReminders={owner.autoReminders} />
        </div>
        <Section title={t("mnQuick")} className="h-full">
      <div className="grid grid-cols-4 gap-2 lg:grid-cols-3" data-testid="quick-actions">
        {[
          { href: "/payments", label: t("qaCollect"), icon: navIcon("/payments"), tone: "bg-brand-600 text-white" },
          ...(isOwner
            ? [
                { href: "/tenants/new", label: t("qaAddTenant"), icon: navIcon("/tenants"), tone: "bg-white" },
                { href: "/expenses", label: t("qaExpense"), icon: navIcon("/expenses"), tone: "bg-white" },
              ]
            : []),
          { href: "/reminders", label: t("qaRemind"), icon: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0", tone: "bg-marigold-100" },
          ...(isOwner ? [{ href: "/cashbook", label: t("cbTitle"), icon: navIcon("/expenses"), tone: "bg-white" }] : []),
          { href: "/maintenance", label: t("navUpkeep"), icon: navIcon("/maintenance"), tone: "bg-white" },
          { href: "/complaints", label: t("qaComplaints"), icon: navIcon("/complaints"), tone: "bg-white" },
        ].map((q) => (
          <Link key={q.href} href={q.href} className={`flex flex-col items-center gap-1 rounded-xl border border-line px-1 py-2.5 text-center text-xs font-semibold transition hover:shadow-sm ${q.tone}`}>
            <Icon d={q.icon} className="h-6 w-6" />
            <span className="leading-tight">{q.label}</span>
          </Link>
        ))}
      </div>
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title={t("duesToCollect")}
          action={
            <span className="flex items-center gap-2">
              <Link href="/reminders" className="btn-secondary btn-sm">
                {t("remindAll")}
              </Link>
              <Link href="/tenants?tab=dues" className="btn-secondary btn-sm">
                {t("viewAll")}
              </Link>
            </span>
          }
          padded={false}
        >
          {dues.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("noDues")} />
            </div>
          ) : (
            <ul className="divide-y divide-line" data-testid="dues-list">
              {dues.slice(0, 6).map(({ t: tn, b }) => (
                <li key={tn.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1 basis-40">
                    <Link href={`/tenants/${tn.id}`} className="text-base font-semibold text-brand-900 hover:underline sm:text-sm">
                      {tn.name}
                    </Link>
                    <p className="truncate text-xs text-muted">{tn.status === "MOVED_OUT" ? `${tn.property.name} · ${t("movedOutShort")}` : bedText(tn)}</p>
                    {tn.payClaimedAt && (
                      <p className="mt-1">
                        <Badge tone="amber">{t("saysPaid")}</Badge>
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-red-700">{rupees(b.outstanding)}</p>
                    <p className="text-xs text-muted">{b.overdueDays === 0 ? t("dueToday") : t("daysOverdue", { n: b.overdueDays })}</p>
                  </div>
                  <div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
                    <a
                      className="btn-accent btn-sm"
                      target="_blank"
                      rel="noreferrer"
                      href={reminderLink({
                        phone: tn.phone,
                        tenantName: tn.name,
                        amount: b.outstanding,
                        propertyName: owner.businessName ?? tn.property.name,
                        since: b.oldestUnpaid,
                        lang: asLang(tn.language ?? lang),
                        payUrl: tokens.get(tn.id) ? `${origin}/pay/${tokens.get(tn.id)}` : undefined,
                      })}
                    >
                      {t("remind")}
                    </a>
                    <Link href={`/tenants/${tn.id}`} className="btn-secondary btn-sm">
                      {t("collect")}
                    </Link>
                  </div>
                  <div className="w-full">
                    <QuickCollect tenantId={tn.id} name={tn.name} amount={rupees(b.outstanding)} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4 sm:space-y-6">
          <Card title={t("rentDueWeek")} padded={false}>
            {upcoming.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">{t("noRentWeek")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {upcoming.slice(0, 6).map(({ t: tn, due }) => (
                  <li key={tn.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                    <Link href={`/tenants/${tn.id}`} className="truncate hover:underline">
                      {tn.name}
                    </Link>
                    <span className="shrink-0 text-xs text-muted">
                      {rupees(tn.monthlyRent)} · {diffDays(due, asOf) === 0 ? t("todayLower") : fmtDate(due, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {isOwner && (
            <Card title={t("recentPayments")} action={<Link href="/payments" className="btn-secondary btn-sm">{t("viewAll")}</Link>} padded={false}>
              {recent.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">{t("noPaymentsYet")}</p>
              ) : (
                <ul className="divide-y divide-line" data-testid="recent-payments">
                  {recent.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                      <span className="min-w-0">
                        <Link href={`/tenants/${p.tenant.id}`} className="block truncate font-medium hover:underline">
                          {p.tenant.name}
                        </Link>
                        <span className="text-xs text-muted">
                          {methodText(t, p.method)} · {fmtDate(p.paidOn, lang)}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-brand-700">{rupees(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}

          <Card title={t("upcomingMoveOuts")} padded={false}>
            {leaving.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">{t("nobodyNotice")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {leaving.map((tn) => (
                  <li key={tn.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                    <Link href={`/tenants/${tn.id}`} className="truncate hover:underline">
                      {tn.name}
                    </Link>
                    <Badge tone="amber">{fmtDate(tn.moveOutDate, lang)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

    </>
  );
}
