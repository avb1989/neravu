import { FirstWeekGuide } from "@/components/first-week-guide";
import { MomentOnce } from "@/components/logo-moment";
import Link from "next/link";
import { db } from "@/lib/db";
import { TodayList } from "@/components/today-list";
import { ActionButton } from "@/components/today-actions";
import { dismissRemindersNote } from "@/app/actions/auto-reminders";
import { TaskBoard } from "@/components/task-board";
import { requireActor } from "@/lib/auth";
import { nextDueDate } from "@/lib/billing";
import { addDays, diffDays, monthRange, periodKey, today } from "@/lib/dates";
import { fmtDate, fmtPeriod, methodText, rupees } from "@/lib/format";
import { reminderLink } from "@/lib/wa-links";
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
import { WhatsAppIcon } from "@/components/icons";
import { taskBoard } from "@/lib/tasks";
import { HomeHero } from "@/components/home-tiles";
import { PAGE_KEYWORDS, TILE_KEYWORDS } from "@/lib/tile-keywords";
import { ownerScope } from "@/lib/scope";
import { PropertyScope } from "@/components/property-scope";
import { HomeTiles, type HomeTile, type HomePage, type HomePerson } from "@/components/home-tiles-grid";
import { cashWithStaff } from "@/lib/cash";
import { allowed } from "@/lib/permissions";
import { moreFor } from "@/lib/nav-items";

export const metadata = { title: "Dashboard" };

/** The areas on Home, in the order people reach for them. Electricity, reports, WhatsApp, caretakers, the cash book, reminders and settings stay on More. */
/** The tiles on Home, in the order a pilot owner needs them. Each person can rearrange them (long press and drag). */
const DEFAULT_TILES = ["dash", "today", "collect", "remind", "tenants", "payments", "expenses", "bank", "cash", "beds", "joiners", "repairs", "properties", "maintenance", "leads", "tips", "more"];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string; v?: string }> }) {
  const sp = await searchParams;
  const view = sp.v === "today" || sp.v === "money" || sp.v === "coming" || sp.v === "full" ? sp.v : "home";
  // The Owner dashboard (full) is tiles only: the money tiles. Today's jobs and the lists have their own tiles on Home.
  const show = (part: "today" | "money" | "coming") => (part === "money" ? view === "money" || view === "full" : view === part);
  const { owner, role, roles, staff } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const asOf = today();
  const month = periodKey(asOf);
  const range = monthRange(month)!;
  await syncRentCharges(owner.id);

  // Which properties the owner chose to look at (kept from last time). null means all of them. Only the owner chooses.
  const sc = isOwner ? await ownerScope(owner.id) : { properties: [] as { id: string; name: string }[], scope: null as string[] | null };
  const scope = sc.scope;
  const inProp = scope ? { propertyId: { in: scope } } : {};

  const [properties, tenants, balances, monthPayments, monthExpenses] = await Promise.all([
    db.property.findMany({
      where: { ownerId: owner.id },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    }),
    db.tenant.findMany({
      where: { ownerId: owner.id, ...inProp, status: { in: ["ACTIVE", "NOTICE"] } },
      include: { property: true, bed: { include: { room: true } } },
    }),
    tenantBalances(owner.id, scope ? { propertyIds: scope } : {}),
    db.payment.aggregate({
      where: { tenant: { ownerId: owner.id, ...inProp }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } },
      _sum: { amount: true },
    }),
    db.expense.aggregate({
      where: { ownerId: owner.id, ...inProp, spentOn: { gte: range.start, lt: range.end } },
      _sum: { amount: true },
    }),
  ]);

  // Every money number comes from lib/money, so the page behind each tile adds up to it.
  const m = isOwner && (view === "money" || view === "today" || view === "full") ? await moneyOverview(owner.id, asOf, scope) : null;
  const beds = m?.beds ?? (await bedsView(owner.id, undefined, scope));
  const todayClose = isOwner && (view === "money" || view === "full") ? await db.dayClose.findUnique({ where: { ownerId_day: { ownerId: owner.id, day: asOf } } }) : null;
  const totalBeds = beds.total;
  const occupied = beds.occupied;
  const occupancy = beds.occupancy;
    const collected = monthPayments._sum.amount ?? 0;
  const expected = tenants.reduce((n, x) => n + x.monthlyRent, 0);
  const recent = isOwner
    ? await db.payment.findMany({
        where: { tenant: { ownerId: owner.id, ...inProp }, amount: { gt: 0 } },
        orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }],
        take: 5,
        include: { tenant: { select: { id: true, name: true } } },
      })
    : [];
  const spent = monthExpenses._sum.amount ?? 0;

  const board = view === "home" ? await taskBoard(owner.id, undefined, new Date(), { staff: !isOwner, finance: allowed({ owner: isOwner, roles: roles ?? [] }, "finance.edit") }) : { open: [] as unknown[] };
  // The numbers written on the home tiles.
  const [toConfirm, openRepairs, newLeads, staffCount] = await Promise.all([
    db.payment.count({ where: { tenant: { ownerId: owner.id, ...inProp }, amount: { gt: 0 }, reconciledAt: null } }),
    db.complaint.count({ where: { ownerId: owner.id, ...inProp, status: { not: "CLOSED" } } }),
    db.lead.count({ where: { ownerId: owner.id, ...inProp, status: "NEW" } }),
    isOwner ? db.staff.count({ where: { ownerId: owner.id, active: true } }) : Promise.resolve(0),
  ]);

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


  // A new owner with no PG yet sees the usual Home, with three setup steps on top. (It used to be a cut-down page with no tiles, so there was no way to reach More, Settings or Log out.)
  const setup = properties.length === 0 ? (
    <div className="mb-4" data-testid="setup-steps">
      <p className="mb-3 text-sm text-muted">{t("setupFirst")}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {[
          ["1", t("step1Title"), t("step1Body"), "/properties"],
          ["2", t("step2Title"), t("step2Body"), "/properties"],
          ["3", t("step3Title"), t("step3Body"), "/tenants/new"],
        ].map(([n, title, body, href]) => (
          <Link key={n} href={href} className="card block p-4 hover:border-brand-200">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-marigold-100 text-sm font-bold text-marigold-700">{n}</span>
            <p className="mt-2 font-semibold text-brand-900">{title}</p>
            <p className="mt-1 text-sm text-muted">{body}</p>
          </Link>
        ))}
      </div>
    </div>
  ) : null;

  // ---- Home tiles: one tile per job an owner reaches for, each opening straight on that job. ----
  const who = { owner: isOwner, roles: roles ?? [] };
  const scopeBar = isOwner ? (
    <PropertyScope
      properties={sc.properties}
      selected={scope ?? []}
      text={{ all: t("scopeAll"), n: t("scopeN", { n: "{n}" }), title: t("scopeTitle"), apply: t("scopeApply"), allBtn: t("scopeAll"), note: t("scopeNote") }}
    />
  ) : null;
  const nav = new Set(moreFor(who).map((n) => n.href));
  const [held, joiners, savedRow] = view === "home"
    ? await Promise.all([
        isOwner ? cashWithStaff(owner.id, undefined, scope) : Promise.resolve([]),
        isOwner || allowed(who, "tenants.manage") ? db.joinRequest.count({ where: { ownerId: owner.id, status: "PENDING", existing: false } }) : Promise.resolve(0),
        isOwner ? db.owner.findUnique({ where: { id: owner.id }, select: { homeTiles: true } }) : staff ? db.staff.findUnique({ where: { id: staff.id }, select: { homeTiles: true } }) : Promise.resolve(null),
      ])
    : [[], 0, null];
  const heldTotal = held.reduce((n, h) => n + h.amount, 0);
  const navTile = (id: string, href: string, extra: Partial<HomeTile> = {}): HomeTile | null => {
    const n = moreFor(who).find((x) => x.href === href);
    return n ? { id, href, title: t(n.key), icon: n.icon as HomeTile["icon"], ...extra } : null;
  };
  const all: (HomeTile | null)[] = [
    isOwner ? { id: "dash", href: "/dashboard?v=full", title: t("hsDash"), icon: "chart", status: t("hsDashS", { recv: rupees(collected), dues: rupees(totalDues) }) } : null,
    { id: "today", href: "/dashboard?v=today", title: t("todayTitle"), icon: "checkcircle", status: board.open.length ? t("hsTaskS", { n: board.open.length }) : t("hsClear"), needs: board.open.length > 0 },
    { id: "collect", href: "/dashboard?v=coming", title: t("hsCollect"), icon: "wallet", status: totalDues ? t("hsCollectS", { amt: rupees(totalDues) }) : t("hsHeroNoDues"), needs: totalDues > 0 },
    nav.has("/reminders") ? { id: "remind", href: "/reminders", title: t("htRemind"), icon: "bell", status: dues.length ? t("hsRemindS", { n: dues.length }) : t("hsClear") } : null,
    navTile("tenants", "/tenants", { status: dues.length ? t("hsTenants", { n: tenants.length, d: dues.length }) : t("hsTenantsN", { n: tenants.length }) }),
    navTile("payments", "/payments", { status: isOwner ? t("hsPay", { amt: rupees(collected) }) : undefined }),
    navTile("expenses", "/expenses", { status: isOwner ? t("hsPay", { amt: rupees(spent) }) : undefined }),
    isOwner ? { id: "bank", href: toConfirm ? "/payments?f=wait" : "/payments/bank-check", title: t("bcTitle"), icon: "bank", status: toConfirm ? t("hsPayWaitN", { n: toConfirm }) : t("hsClear"), needs: toConfirm > 0 } : null,
    isOwner ? { id: "cash", href: "/money/caretaker", title: t("hsCash"), icon: "cash", status: heldTotal ? t("hsCashS", { amt: rupees(heldTotal) }) : t("hsCashNone"), needs: heldTotal > 0 } : null,
    isOwner ? { id: "beds", href: "/money/vacancy", title: t("hsBeds"), icon: "bed", status: beds.vacant ? t("hsBedsS", { n: beds.vacant, amt: rupees(beds.vacantRent) }) : t("hsBedsNone"), needs: beds.vacant > 0 } : null,
    isOwner || allowed(who, "tenants.manage") ? { id: "joiners", href: "/tenants/joining", title: t("joiningTitle"), icon: "userplus", status: joiners ? t("hsJoinS", { n: joiners }) : t("hsJoinNone"), needs: joiners > 0 } : null,
    navTile("repairs", "/complaints", { status: openRepairs ? t("hsOpen", { n: openRepairs }) : t("hsClear"), needs: openRepairs > 0 }),
    navTile("properties", "/properties", { status: t("hsProps", { n: properties.length, pct: occupancy }) }),
    navTile("maintenance", "/maintenance"),
    navTile("leads", "/leads", { status: newLeads ? t("hsNew", { n: newLeads }) : t("hsClear"), needs: newLeads > 0 }),
    navTile("tips", "/tips", { status: t("tipsTile") }),
    { id: "more", href: "/more", title: t("navMore"), icon: "grid", status: t("hsMoreS") },
  ];
  const tilesList = all.filter((x): x is HomeTile => !!x).map((x) => ({ ...x, keywords: TILE_KEYWORDS[x.id] ?? "" }));
  // Tenants for the search box: name, number and where they stay.
  // Tenants with dues show what they owe (the owner only), so "who owes" can list them.
  const people: HomePerson[] = view === "home"
    ? tenants.map((tn) => {
        const due = isOwner ? (balances.get(tn.id)?.outstanding ?? 0) : 0;
        return { id: tn.id, name: tn.name, phone: tn.phone, place: bedText(tn), ...(due > 0 ? { due, dueLabel: t("hsDueAmt", { amt: rupees(due) }) } : {}) };
      })
    : [];
  // Every other page the person may open, so the search finds "electricity" or "reports" without going through More.
  const tilePaths = new Set(tilesList.map((x) => x.href.split("?")[0]));
  const pages: HomePage[] = view === "home"
    ? [
        ...moreFor(who).filter((n) => !tilePaths.has(n.href) && n.href !== "/more" && n.href !== "/dashboard").map((n) => ({ href: n.href, title: t(n.key), icon: n.icon as HomePage["icon"], keywords: PAGE_KEYWORDS[n.href] ?? "" })),
        ...(isOwner || allowed(who, "tenants.manage") ? [{ href: "/tenants/new", title: t("qaAddTenant"), icon: "userplus" as HomePage["icon"], keywords: PAGE_KEYWORDS["/tenants/new"] }] : []),
      ]
    : [];
  let saved: string[] = [];
  try {
    saved = savedRow?.homeTiles ? (JSON.parse(savedRow.homeTiles) as string[]) : [];
  } catch {
    saved = [];
  }
  const rank = (id: string) => (saved.includes(id) ? saved.indexOf(id) : saved.length + DEFAULT_TILES.indexOf(id));
  const homeTiles = [...tilesList].sort((a, b) => rank(a.id) - rank(b.id));

  return (
    <>
      {sp.denied && (
        <p role="alert" className="mb-4 rounded-lg bg-marigold-100 px-4 py-2.5 text-sm text-marigold-700">
          {t("deniedBanner")}
        </p>
      )}
      {view === "home" && isOwner && owner.remindersTurnedOn && (
        <div className="mb-4 rounded-xl bg-brand-50 px-4 py-3" data-testid="reminders-on-note">
          <p className="text-sm font-semibold text-brand-900">{t("remOnNote")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <ActionButton action={dismissRemindersNote} label={t("remOnOk")} className="btn-primary btn-sm" />
            <Link href="/auto-reminders" className="btn-secondary btn-sm">{t("remOnChange")}</Link>
          </div>
        </div>
      )}
      {view === "home" && isOwner && expected > 0 && collected > 0 && totalDues === 0 && (
        <MomentOnce kind="collected" id={`collected-${asOf.toISOString().slice(0, 7)}`} title={t("mmCollected")} sub={t("mmCollectedSub", { month: fmtDate(asOf, lang).replace(/^\d+\s/, ""), amt: rupees(collected) })} />
      )}
      {view === "home" && (
        <>
      <PageHeader
        title={t("greeting", { name: (isOwner ? owner.name : (staff?.name ?? owner.name)).split(" ")[0] })}
        subtitle={t("howLook", { date: fmtDate(asOf, lang) })}
      />
      {scopeBar}
      {setup}
      {!setup && <FirstWeekGuide
        id={isOwner ? "owner" : "staff"}
        title={t("fwTitle")}
        sub={t("fwSub")}
        doneLabel={t("fwDone")}
        jobs={
          isOwner
            ? [
                { href: "/dashboard?v=today", title: t("fwO1"), hint: t("fwO1h") },
                { href: "/payments?f=wait", title: t("fwO2"), hint: t("fwO2h") },
                { href: "/complaints", title: t("fwO3"), hint: t("fwO3h") },
              ]
            : [
                { href: "/dashboard?v=today", title: t("fwC1"), hint: t("fwC1h") },
                { href: "/payments", title: t("fwC2"), hint: t("fwC2h") },
                { href: "/expenses", title: t("fwC3"), hint: t("fwC3h") },
              ]
        }
      />}
      <HomeHero
        money={isOwner && !setup ? { title: t("hsHeroTitle"), received: rupees(collected), of: t("hsHeroOf", { amt: rupees(expected) }), pct: expected ? Math.round((collected / expected) * 100) : 0, dues: totalDues ? t("hsHeroDues", { amt: rupees(totalDues) }) : t("hsHeroNoDues"), duesHref: "/dashboard?v=coming" } : undefined}
        actions={[
          { href: "/payments", label: t("qaCollect"), icon: navIcon("/payments"), primary: true },
          ...(isOwner ? [{ href: "/tenants/new", label: t("qaAddTenant"), icon: navIcon("/tenants") }, { href: "/expenses", label: t("qaExpense"), icon: navIcon("/expenses") }] : []),
          { href: "/reminders", label: t("qaRemind"), icon: navIcon("/reminders") },
        ]}
      />
      <HomeTiles
        tiles={homeTiles}
        defaultOrder={DEFAULT_TILES}
        labels={{ hint: t("hsMoveHint"), arranging: t("hsArranging"), done: t("hsDone"), reset: t("hsReset"), earlier: t("hsEarlier"), later: t("hsLater"), drag: t("hsDrag"), search: t("hsSearchAll"), tenants: t("navTenants"), noMatch: t("hsNoMatch"), allTenants: t("hsAllTenants"), pages: t("hsPagesTitle"), owes: t("hsOwesTitle"), clear: t("hsSearchClear") }}
        people={people}
        pages={pages}
      />
        </>
      )}
      {view !== "home" && (
        <PageHeader
          title={view === "today" ? t("todayTitle") : view === "money" ? t("hsMoney") : view === "full" ? t("hsDash") : t("hsComing")}
          back={{ href: "/dashboard", label: t("navDashboard") }}
        />
      )}
      {view !== "home" && scopeBar}
      {show("today") && (
        <>
      {/* The first thing anyone sees: today's jobs, in order. Neravu closes each one when it sees the evidence. */}
      <TaskBoard owner={owner} isOwner={isOwner} finance={allowed({ owner: isOwner, roles: roles ?? [] }, "finance.edit")} />

      {/* Today: the briefing numbers, what to do first, and everything waiting for a tap, in one card. */}
      <div className="mb-3 grid gap-3 lg:grid-cols-3">
        <Section title={t("todayTitle")} className="lg:col-span-2" testid="today-card">
          {m && (
            <div className="mb-3 border-b border-line pb-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="briefing-tiles">
                <Tile dense tone={m.brief.overdue ? "warn" : "good"} href="/money/dues" label={t("mnBOverdue")} value={`${m.brief.overdue}`} />
                <Tile dense tone={m.brief.newLeads ? "warn" : "plain"} href="/leads" label={t("mnBLeads")} value={`${m.brief.newLeads}`} />
                <Tile dense tone={m.brief.moveOuts.length ? "warn" : "plain"} href="/tenants" label={t("mnBMoveOuts")} value={`${m.brief.moveOuts.length}`} />
                <Tile dense tone={m.brief.stale.length ? "red" : "plain"} href="/complaints" label={t("mnBStale")} value={`${m.brief.stale.length}`} />
              </div>
            </div>
          )}
          <TodayList bare ownerId={owner.id} isOwner={isOwner} staffId={staff?.id ?? null} autoReminders={owner.autoReminders} />
        </Section>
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
          { href: "/reminders", label: t("qaRemind"), icon: navIcon("/reminders"), tone: "bg-marigold-100" },
          ...(isOwner ? [{ href: "/cashbook", label: t("cbTitle"), icon: navIcon("/cashbook"), tone: "bg-white" }] : []),
          { href: "/maintenance", label: t("navUpkeep"), icon: navIcon("/maintenance"), tone: "bg-white" },
          { href: "/complaints", label: t("qaComplaints"), icon: navIcon("/complaints"), tone: "bg-white" },
        ].map((q) => (
          <Link key={q.href} href={q.href} className={`flex flex-col items-center gap-1 rounded-xl border border-line px-1 py-2.5 text-center text-xs font-semibold transition hover:shadow-sm ${q.tone}`}>
            <Icon name={q.icon} className="h-6 w-6" />
            <span className="leading-tight">{q.label}</span>
          </Link>
        ))}
      </div>
        </Section>
      </div>

        </>
      )}
      {show("money") && (
        <>
      {/* Every number is a link to the rows behind it; tiles carry numbers only, the unit is in the label. */}
      {m ? (
        <div className="mb-4 space-y-3 sm:mb-6" data-testid="kpis">
          <div className="grid gap-3 lg:grid-cols-3">
            <Section title={t("dsMonth")} className="lg:col-span-2">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="collections-tiles">
                <Tile dense tone="plain" href="/money/collected" label={t("dtExpected")} value={rupees(m.expected)} />
                <Tile dense tone="brand" href="/money/collected" label={t("dtReceived")} value={rupees(m.collected)} progress={m.expected ? Math.round((m.collected / m.expected) * 100) : 0} />
                <Tile dense tone={totalDues ? "warn" : "good"} href="/money/dues" label={t("dtPending")} value={rupees(totalDues)} />
                <Tile dense tone="plain" href="/money/depositin" label={t("dtDepIn")} value={rupees(m.depositIn)} />
                <Tile dense tone="plain" href="/money/expenses" label={t("dtSpent")} value={rupees(m.spent)} />
                <Tile dense tone={m.profit < 0 ? "red" : "good"} href="/money/profit" label={t("dtProfit")} value={rupees(m.profit)} />
              </div>
            </Section>
            <Section title={t("mnSecCash")}>
              <div className="grid grid-cols-2 gap-2" data-testid="money-tiles">
                <Tile dense tone="good" href="/money/cash" label={t("dtInHand")} value={rupees(m.cash.expected)} />
                <Tile dense tone={m.heldTotal && m.oldestHeldDays >= 7 ? "red" : m.heldTotal ? "warn" : "plain"} href="/money/caretaker" label={t("dtWithStaff")} value={rupees(m.heldTotal)} />
                <Tile dense tone="plain" href="/money/deposits" label={t("dtHeldFor")} value={rupees(m.deposits.total)} />
                <Link href="/cashbook" data-testid="close-strip" className={`flex flex-col justify-center rounded-xl border p-2.5 text-xs font-semibold sm:p-3 ${todayClose ? "border-brand-100 bg-brand-50 text-brand-700" : "border-marigold-400/50 bg-marigold-100/70 text-marigold-700"}`}>
                  <span>{todayClose ? `✓ ${t("mnDayClosed")}` : t("mnDayNotClosed")}</span>
                  <span className="mt-1 underline">{todayClose ? t("cbTitle") : t("cbCloseBtn")}</span>
                </Link>
              </div>
            </Section>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            <Section title={t("dsBeds")}>
              <div className="grid grid-cols-3 gap-2">
                <Tile dense tone="plain" href="/money/occupancy" label={t("dtFilledPct")} value={`${occupancy}`} progress={occupancy} />
                <Tile dense tone="plain" href="/money/occupancy" label={t("dtFilled")} value={`${occupied}`} />
                <Tile dense tone={beds.vacant ? "warn" : "good"} href="/money/vacancy" label={t("dtEmpty")} value={`${beds.vacant}`} />
                <Tile dense tone={beds.vacant ? "warn" : "plain"} href="/money/vacancy" label={t("dtRentLost")} hint={t("dtPerMonth")} value={rupees(beds.vacantRent)} />
                <Tile dense tone="plain" href="/money/vacancy" label={t("dtDaysEmpty")} value={`${beds.avgVacantDays}`} />
                <Tile dense tone="plain" href="/money/food" label={t("dtFood")} hint={t("dtPerDay")} value={rupees(m.food.perHead)} />
              </div>
            </Section>
            <Section title={t("mnTLeak")}>
              <div className="grid grid-cols-2 gap-2" data-testid="leak-tiles">
                <Tile dense tone={m.leak.total ? "warn" : "good"} href="/money/leakage" label={t("dtTotal")} value={rupees(m.leak.total)} />
                <Tile dense tone="plain" href="/money/leakage" label={t("dtUnpaidRent")} value={rupees(m.leak.rent)} />
                <Tile dense tone="plain" href="/money/leakage" label={t("dtUnpaidDep")} value={rupees(m.leak.deposit)} />
                <Tile dense tone="plain" href="/money/leakage" label={t("dtUnpaidOther")} value={rupees(m.leak.other)} />
                <Tile dense tone={m.leak.left ? "warn" : "plain"} href="/money/leakage" label={t("dtMovedOut")} value={rupees(m.leak.left)} />
                <Tile dense tone="plain" href="/money/leakage" label={t("dtDiscounts")} hint={t("dtPerMonth")} value={rupees(m.leak.discountTotal)} />
              </div>
            </Section>
            <Section title={t("dsProps")} action={<Link href="/money/profitability" className="text-xs font-semibold text-brand-600 underline">{t("mnSeeAll")}</Link>}>
              <div className="grid grid-cols-2 gap-2" data-testid="property-tiles">
                {[...m.profits.properties].sort((a, b) => b.profit - a.profit).map((p) => (
                  <Tile key={p.id} dense tone={p.profit < 0 ? "red" : "good"} href={`/money/profitability`} label={p.name} value={rupees(p.profit)} progress={p.beds ? Math.round((p.occupied / p.beds) * 100) : 0} />
                ))}
              </div>
            </Section>
          </div>
        </div>
      ) : (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:mb-6" data-testid="kpis">
          <Tile dense href="/tenants?tab=dues" tone={totalDues ? "warn" : "good"} label={t("pendingDues")} value={rupees(totalDues)} />
          <Tile dense href="/properties" label={t("mnTOccupancy")} value={`${occupancy}`} progress={occupancy} />
        </div>
      )}

        </>
      )}
      {show("coming") && (
        <>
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
                <li key={tn.id} className="row-click flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1 basis-40">
                    <Link href={`/tenants/${tn.id}`} className="row-link text-base font-semibold text-brand-900 hover:underline sm:text-sm">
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
                      className="btn-wa btn-sm"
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
                      <WhatsAppIcon className="h-4 w-4" /> {t("remind")}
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
          {isOwner && (
            <Card title={t("recentPayments")} action={<Link href="/payments" className="btn-secondary btn-sm">{t("viewAll")}</Link>} padded={false}>
              {recent.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted">{t("noPaymentsYet")}</p>
              ) : (
                <ul className="divide-y divide-line" data-testid="recent-payments">
                  {recent.map((p) => (
                    <li key={p.id} className="row-click flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                      <span className="min-w-0">
                        <Link href={`/tenants/${p.tenant.id}`} className="row-link block truncate font-medium hover:underline">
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
                  <li key={tn.id} className="row-click flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                    <Link href={`/tenants/${tn.id}`} className="row-link truncate hover:underline">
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
      )}
    </>
  );
}
