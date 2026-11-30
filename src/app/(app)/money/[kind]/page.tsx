import { BackLink } from "@/components/back-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCap, requireCapActor } from "@/lib/auth";
import { ownerScope } from "@/lib/scope";
import { PropertyScope } from "@/components/property-scope";
import { today } from "@/lib/dates";
import { categoryText, fmtDate, methodText, rupees } from "@/lib/format";
import { tenantBalances } from "@/lib/ledger";
import { cashWithStaff } from "@/lib/cash";
import { MONEY_KINDS, moneyOverview, monthMoney, type MoneyKind, type LeakKind } from "@/lib/money";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { AddsUp, MHero, MRow, MTotal } from "@/components/money-bits";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Money" };

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/**
 * Tap a number on the dashboard and land here: the rows behind it, and a line that says
 * they add up to the same figure ("adds up ✓"). Owner only.
 */
const RELATED: Record<MoneyKind, (MoneyKind | `/${string}`)[]> = {
  cash: ["caretaker", "deposits", "/cashbook"],
  caretaker: ["cash", "collected", "/staff"],
  vacancy: ["occupancy", "leakage", "profitability", "/leads", "/properties"],
  occupancy: ["vacancy", "profitability", "/properties"],
  profit: ["collected", "expenses", "profitability", "depositin"],
  collected: ["profit", "dues", "depositin", "/payments"],
  expenses: ["profit", "food", "/expenses"],
  food: ["expenses", "occupancy"],
  deposits: ["depositin", "cash", "/tenants"],
  dues: ["leakage", "collected", "/reminders"],
  leakage: ["dues", "vacancy", "collected"],
  profitability: ["profit", "occupancy", "vacancy"],
  unmatched: ["collected", "/dashboard"],
  depositin: ["collected", "deposits"],
  bills: ["profit", "expenses", "/bills"],
};
const KIND_LABEL: Record<MoneyKind, MsgKey> = {
  cash: "mnCash", caretaker: "mnCaretaker", vacancy: "mnVacancy", occupancy: "occupancy", profit: "mnProfit", collected: "mnCollected", expenses: "expensesMonth",
  food: "mnFood", deposits: "mnDeposits", dues: "pendingDues", leakage: "mnLeak", profitability: "mnProfitability", unmatched: "mnUnmatched", depositin: "mnDepIn", bills: "bdPageTitle",
};
const PAGE_LABEL: Record<string, MsgKey> = { "/bills": "navBills", "/cashbook": "cbTitle", "/staff": "navStaff", "/leads": "navLeads", "/properties": "navProperties", "/tenants": "navTenants", "/payments": "navPayments", "/expenses": "navExpenses", "/reminders": "qaRemind", "/dashboard": "navDashboard" };

/** Where to go next from a money page: the other money pages it relates to, and the pages where the work is done. */
async function Related({ kind }: { kind: MoneyKind }) {
  const { t } = await getT();
  return (
    <nav className="mx-auto mt-6 max-w-3xl" aria-label={t("mnGoTo")} data-testid="related">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">{t("mnGoTo")}</p>
      <div className="flex flex-wrap gap-2">
        {RELATED[kind].map((r) => {
          const page = r.startsWith("/");
          return (
            <Link key={r} href={page ? r : `/money/${r}`} className="btn-secondary btn-sm">
              {t(page ? PAGE_LABEL[r] : KIND_LABEL[r as MoneyKind])}
              {page ? " →" : ""}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default async function MoneyDetailPage(props: { params: Promise<{ kind: string }> }) {
  const { kind } = await props.params;
  const actor = await requireCapActor("finance.view");
  const { t } = await getT();
  const sc = actor.role === "OWNER" ? await ownerScope(actor.owner.id) : null;
  return (
    <>
      {sc && (
        <div className="mx-auto max-w-3xl">
          <PropertyScope
            properties={sc.properties}
            selected={sc.scope ?? []}
            text={{ all: t("scopeAll"), n: t("scopeN", { n: "{n}" }), title: t("scopeTitle"), apply: t("scopeApply"), allBtn: t("scopeAll"), note: t("scopeNote") }}
          />
        </div>
      )}
      <MoneyDetail {...props} />
      {(MONEY_KINDS as string[]).includes(kind) && <Related kind={kind as MoneyKind} />}
    </>
  );
}

async function MoneyDetail({ params }: { params: Promise<{ kind: string }> }) {
  const { kind: raw } = await params;
  if (!(MONEY_KINDS as string[]).includes(raw)) notFound();
  const kind = raw as MoneyKind;
  const owner = await requireCap("finance.view");
  const { t, lang } = await getT();
  const asOf = today();
  // The properties the owner chose to look at: the same ones as on the dashboard, so the rows add up to the tile.
  const { scope } = await ownerScope(owner.id);
  const inProp = scope ? { propertyId: { in: scope } } : {};
  const o = await moneyOverview(owner.id, asOf, scope);
  const ok = (amt: number) => t("mnAddsUp", { amt: rupees(amt) });
  const bad = (rows: number, tile: number) => t("mnNoAdd", { rows: rupees(rows), tile: rupees(tile) });
  const d = (x: Date) => fmtDate(x, lang);
  // Where the full list lives, for the tiles that used to open it directly.
  const onward: Partial<Record<MoneyKind, [string, "payments" | "expenses" | "mnTenants" | "mnProperties"]>> = {
    collected: ["/payments", "payments"],
    expenses: ["/expenses", "expenses"],
    dues: ["/tenants?tab=dues", "mnTenants"],
    occupancy: ["/properties", "mnProperties"],
  };
  const go = onward[kind];
  const sourceLine = (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <BackLink fallback="/dashboard" className="text-sm font-semibold text-brand-600 underline" />
      {go && (
        <Link href={go[0]} className="btn-secondary btn-sm">
          {t(go[1] === "payments" ? "navPayments" : go[1] === "expenses" ? "navExpenses" : go[1] === "mnTenants" ? "navTenants" : "navProperties")} →
        </Link>
      )}
    </div>
  );

  // ---- Cash in hand ----
  if (kind === "cash") {
    const c = o.cash;
    const ins = c.lines.filter((l) => l.dir === "in");
    const outs = c.lines.filter((l) => l.dir === "out");
    const rows = c.opening + sum(ins.map((l) => l.amount)) - sum(outs.map((l) => l.amount));
    const withYou = c.expected - o.heldTotal;
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnCash")} subtitle={t("mnCashSub")} />
        <MHero value={rupees(c.expected)} tone={c.expected < 0 ? "red" : undefined} hint={t("mnCashSplit", { you: rupees(withYou), staff: rupees(o.heldTotal) })} />
        <div className="space-y-4">
          <Card title={t("mnHowWorked")}>
            <ul className="divide-y divide-line">
              <MRow label={c.openingDay ? t("mnCountedOn", { date: d(c.openingDay) }) : t("mnMonthStart")} sub={c.openingDay ? t("mnCountedHint") : t("mnNeverCounted")} amount={rupees(c.opening)} />
              {ins.map((l) => (
                <MRow key={l.id} label={`+ ${l.label}`} sub={`${d(l.date)}${l.sub ? ` · ${t("recordedByName", { name: l.sub })}` : ""}`} amount={rupees(l.amount)} tone="in" href={l.href} />
              ))}
              {outs.map((l) => (
                <MRow
                  key={l.id}
                  label={`− ${l.kind === "REFUND" ? `${t("refundLabel")} · ${l.label}` : categoryText(t, l.label)}`}
                  sub={`${d(l.date)}${l.sub ? ` · ${l.sub}` : ""}`}
                  amount={rupees(l.amount)}
                  tone="out"
                  href={l.href}
                />
              ))}
              <MTotal label={t("mnShouldBeInHand")} amount={rupees(rows)} />
            </ul>
          </Card>
          <AddsUp rows={rows} tile={c.expected} okText={ok(c.expected)} badText={bad(rows, c.expected)} />
          <Card title={t("mnWhereIsIt")}>
            <ul className="divide-y divide-line">
              <MRow label={t("mnWithYou")} amount={rupees(withYou)} />
              <MRow label={t("mnWithCaretakers")} sub={o.held.map((h) => h.name).join(", ") || undefined} amount={rupees(o.heldTotal)} href="/money/caretaker" />
              <MTotal label={t("mnTotal")} amount={rupees(withYou + o.heldTotal)} />
            </ul>
          </Card>
          <Link href="/cashbook" className="btn-primary w-full text-center">
            {t("mnCountCash")}
          </Link>
        </div>
      </div>
    );
  }

  // ---- Cash held by caretakers ----
  if (kind === "caretaker") {
    const rows = sum(o.held.flatMap((h) => h.rows.map((r) => r.amount)));
    const other = sum((await cashWithStaff(owner.id, undefined, scope)).map((c) => c.amount));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnCaretaker")} subtitle={t("mnCaretakerSub")} />
        <MHero value={rupees(o.heldTotal)} tone={o.oldestHeldDays >= 7 ? "warn" : undefined} hint={o.held.length ? t("mnOldest", { n: o.oldestHeldDays }) : t("mnNobodyHolds")} />
        <div className="space-y-4">
          {o.held.map((h) => (
            <Card key={h.staffId} title={`${h.name} · ${rupees(h.amount)}`} action={<span className="text-xs text-muted">{t("mnOldest", { n: h.oldestDays })}</span>}>
              <ul className="divide-y divide-line" data-testid={`held-${h.staffId}`}>
                {h.rows.map((r) => (
                  <MRow key={r.id} label={r.tenant} sub={`${d(r.paidOn)} · ${r.days === 0 ? t("todayLower") : t("mnDaysAgo", { n: r.days })}`} amount={rupees(r.amount)} href={`/tenants/${r.tenantId}`} />
                ))}
                <MTotal label={h.name} amount={rupees(sum(h.rows.map((r) => r.amount)))} />
              </ul>
            </Card>
          ))}
          <AddsUp rows={rows} tile={o.heldTotal} okText={ok(o.heldTotal)} badText={bad(rows, o.heldTotal)} />
          {rows !== other && <p className="text-sm text-red-700">{bad(rows, other)}</p>}
          {o.held.length > 0 && (
            <Link href="/staff" className="btn-primary w-full text-center">
              {t("cbHandover")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  // ---- Empty beds ----
  if (kind === "vacancy") {
    const vacant = o.beds.properties.map((p) => ({ ...p, empty: p.beds.filter((b) => !b.tenant).sort((a, b) => b.vacantDays - a.vacantDays) })).filter((p) => p.empty.length);
    const leads = await db.lead.findMany({ where: { ownerId: owner.id, ...inProp, status: { in: ["NEW", "CONTACTED", "VISIT"] } }, select: { id: true, name: true, phone: true, note: true, status: true, propertyId: true }, orderBy: { createdAt: "desc" } });
    const rows = sum(vacant.flatMap((p) => p.empty.map((b) => b.rent)));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnVacancy")} subtitle={t("mnVacancySub")} />
        <MHero value={rupees(o.beds.vacantRent)} tone={o.beds.vacant ? "warn" : undefined} hint={`${t("mnVacancyHint", { day: rupees(o.beds.vacantPerDay), n: o.beds.vacant })} · ${t("mnVacantAvg", { n: o.beds.avgVacantDays })}`} />
        <div className="space-y-4">
          {vacant.length === 0 ? (
            <Card>
              <p className="text-sm font-semibold text-brand-700">{t("mnNoEmpty")}</p>
            </Card>
          ) : (
            vacant.map((p) => (
              <Card key={p.id} title={`${p.name} · ${rupees(sum(p.empty.map((b) => b.rent)))}`}>
                <ul className="divide-y divide-line">
                  {p.empty.map((b) => (
                    <MRow key={b.id} label={`${b.room}${b.label}`} sub={`${t("mnVacantFor", { n: b.vacantDays })} · ${t("mnBedRent")}`} amount={rupees(b.rent)} testid="vacant-bed" href={`/properties/${p.id}`} />
                  ))}
                </ul>
                {leads.filter((l) => l.propertyId === p.id).length > 0 && (
                  <div className="mt-3 rounded-xl bg-canvas p-3 text-sm" data-testid="vacant-leads">
                    <p className="mb-1 font-semibold text-brand-900">{t("mnEnquiries", { n: leads.filter((l) => l.propertyId === p.id).length })}</p>
                    <ul className="space-y-1">
                      {leads.filter((l) => l.propertyId === p.id).map((l) => (
                        <li key={l.id} className="flex justify-between gap-2">
                          <span className="truncate">{l.name}{l.note ? ` · ${l.note}` : ""}</span>
                          <a className="shrink-0 font-semibold text-brand-600 underline" href={`tel:${l.phone}`}>{l.phone}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            ))
          )}
          <AddsUp rows={rows} tile={o.beds.vacantRent} okText={ok(o.beds.vacantRent)} badText={bad(rows, o.beds.vacantRent)} />
          <Link href="/properties" className="btn-secondary w-full text-center">
            {t("mnShareVacancies")}
          </Link>
        </div>
      </div>
    );
  }

  // ---- Occupancy ----
  if (kind === "occupancy") {
    const rows = sum(o.beds.properties.map((p) => p.beds.filter((b) => b.tenant).length));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("occupancy")} subtitle={t("mnOccSub")} />
        <MHero value={`${o.beds.occupancy}%`} hint={t("bedsFilled", { occ: o.beds.occupied, beds: o.beds.total })} />
        <div className="space-y-4">
          {o.beds.properties.map((p) => (
            <Card key={p.id} title={`${p.name} · ${p.occupied}/${p.beds.length}`}>
              <ul className="divide-y divide-line">
                {p.beds.map((b) => (
                  <MRow key={b.id} label={`${b.room}${b.label}`} sub={b.tenant ? undefined : t("mnEmpty")} amount={b.tenant ? b.tenant.name : "—"} href={b.tenant ? `/tenants/${b.tenant.id}` : `/properties/${p.id}`} />
                ))}
              </ul>
            </Card>
          ))}
          <AddsUp rows={rows} tile={o.beds.occupied} okText={t("mnBedsAddUp", { occ: o.beds.occupied, beds: o.beds.total })} badText={bad(rows, o.beds.occupied)} />
        </div>
      </div>
    );
  }

  // ---- Collected ----
  if (kind === "collected") {
    const m = await monthMoney(owner.id, asOf, scope);
    const people = await db.tenant.findMany({ where: { ownerId: owner.id, ...inProp, status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true, name: true, monthlyRent: true }, orderBy: { name: "asc" } });
    const expectedRows = sum(people.map((p) => p.monthlyRent));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnCollected")} subtitle={t("mnCollectedSub")} />
        <MHero value={rupees(o.collected)} hint={t("ofExpected", { amt: rupees(o.expected) })} />
        <div className="space-y-4">
          <Card title={t("mnMoneyIn")}>
            {m.ins.filter((r) => r.amount - r.dep > 0).length === 0 ? (
              <p className="text-sm text-muted">{t("cbNothingIn")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {m.ins.filter((r) => r.amount - r.dep > 0).map((r) => (
                  <MRow key={r.id} label={r.tenant} sub={`${d(r.paidOn)} · ${methodText(t, r.method)}${r.by ? ` · ${t("recordedByName", { name: r.by })}` : ""}${r.dep ? ` · ${t("mnOfWhichDeposit", { amt: rupees(r.dep) })}` : ""}`} amount={rupees(r.amount - r.dep)} tone="in" href={`/tenants/${r.tenantId}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(m.totalIn)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={m.totalIn} tile={o.collected} okText={ok(o.collected)} badText={bad(m.totalIn, o.collected)} />
          {m.totalDeposit > 0 && (
            <Card title={`${t("mnDepositsTaken")} · ${rupees(m.totalDeposit)}`}>
              <ul className="divide-y divide-line" data-testid="deposits-taken">
                {m.ins.filter((r) => r.dep > 0).map((r) => (
                  <MRow key={r.id} label={r.tenant} sub={d(r.paidOn)} amount={rupees(r.dep)} href={`/tenants/${r.tenantId}`} />
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">{t("mnDepositsTakenNote")}</p>
            </Card>
          )}
          <Card title={t("mnExpectedRent")}>
            <ul className="divide-y divide-line" data-testid="expected-rows">
              {people.map((p) => (
                <MRow key={p.id} label={p.name} amount={rupees(p.monthlyRent)} href={`/tenants/${p.id}`} />
              ))}
              <MTotal label={t("mnTotal")} amount={rupees(expectedRows)} />
            </ul>
          </Card>
          <AddsUp rows={expectedRows} tile={o.expected} okText={t("mnExpectedAddsUp", { amt: rupees(o.expected) })} badText={bad(expectedRows, o.expected)} />
        </div>
      </div>
    );
  }

  // ---- Expenses ----
  if (kind === "expenses") {
    const m = await monthMoney(owner.id, asOf, scope);
    const cashPaid = sum(m.outs.filter((x) => x.paidBy === "CASH").map((x) => x.amount));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("expensesMonth")} subtitle={t("mnExpensesSub")} />
        <MHero value={rupees(o.spent)} hint={t("mnPaidFromCash", { cash: rupees(cashPaid), other: rupees(m.totalOut - cashPaid) })} />
        <div className="space-y-4">
          <Card title={t("mnEveryExpense")}>
            {m.outs.length === 0 ? (
              <p className="text-sm text-muted">{t("cbNothingOut")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {m.outs.map((r) => (
                  <MRow key={r.id} label={categoryText(t, r.category)} sub={`${d(r.spentOn)}${r.vendor ? ` · ${r.vendor}` : ""} · ${r.paidBy === "CASH" ? t("mnPaidCash") : t("mnPaidOther")}${r.by ? ` · ${r.by}` : ""}`} amount={rupees(r.amount)} tone="out" href={`/expenses/${r.id}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(m.totalOut)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={m.totalOut} tile={o.spent} okText={ok(o.spent)} badText={bad(m.totalOut, o.spent)} />
        </div>
      </div>
    );
  }

  // ---- Profit ----
  if (kind === "profit") {
    const m = await monthMoney(owner.id, asOf, scope);
    const byMethod = new Map<string, number>();
    for (const r of m.ins) if (r.amount - r.dep > 0) byMethod.set(r.method, (byMethod.get(r.method) ?? 0) + r.amount - r.dep);
    const byCat = new Map<string, number>();
    for (const r of m.outs) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount);
    const inSum = sum([...byMethod.values()]);
    const outSum = sum([...byCat.values()]);
    const rows = inSum - outSum;
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnProfit")} subtitle={t("mnProfitSub")} />
        <MHero value={rupees(o.profit)} tone={o.profit < 0 ? "red" : undefined} hint={t("mnProfitHint", { inAmt: rupees(o.collected), out: rupees(o.spent) })} />
        <div className="space-y-4">
          <Card title={t("mnMoneyIn")} action={<Link href="/money/collected" className="btn-secondary btn-sm">{t("mnSeeRows")}</Link>}>
            <ul className="divide-y divide-line">
              {[...byMethod].map(([m2, v]) => (
                <MRow key={m2} label={methodText(t, m2)} amount={rupees(v)} tone="in" href="/money/collected" />
              ))}
              <MTotal label={t("mnTotal")} amount={rupees(inSum)} />
            </ul>
          </Card>
          <Card title={t("mnMoneyOut")} action={<Link href="/money/expenses" className="btn-secondary btn-sm">{t("mnSeeRows")}</Link>}>
            <ul className="divide-y divide-line">
              {[...byCat].sort((a, b) => b[1] - a[1]).map(([c, v]) => (
                <MRow key={c} label={categoryText(t, c)} amount={rupees(v)} tone="out" href="/money/expenses" />
              ))}
              <MTotal label={t("mnTotal")} amount={rupees(outSum)} />
            </ul>
          </Card>
          <Card>
            <ul>
              <MTotal label={`${t("mnProfit")} (${rupees(inSum)} − ${rupees(outSum)})`} amount={rupees(rows)} />
            </ul>
          </Card>
          <AddsUp rows={rows} tile={o.profit} okText={ok(o.profit)} badText={bad(rows, o.profit)} />
          <p className="text-xs text-muted">{t("mnProfitNote")}</p>
        </div>
      </div>
    );
  }

  // ---- Bills: what they cost every month, and what counts for this month ----
  if (kind === "bills") {
    const b = o.bills;
    const rows = b.rows.filter((r) => r.every > 0 && r.amount > 0);
    const rowsSum = sum(rows.map((r) => r.perMonth));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("bdPageTitle")} subtitle={t("bdPageSub")} />
        <MHero value={rupees(b.running)} hint={t("bdEqRun", { monthly: rupees(b.monthly), spread: rupees(b.spread), total: rupees(b.running) })} />
        <div className="space-y-4">
          <Card title={t("bdRowsT")}>
            {rows.length === 0 ? (
              <p className="text-sm text-muted">{t("bdNone")}</p>
            ) : (
              <ul className="divide-y divide-line" data-testid="bill-rows">
                {rows.map((r) => (
                  <MRow key={r.id} label={r.name} sub={`${t(`billEvery${r.every}` as MsgKey)} · ${rupees(r.amount)}${r.property ? ` · ${r.property}` : ""}`} amount={t("bdPerMonth", { amt: rupees(r.perMonth) })} href="/bills" />
                ))}
                <MTotal label={t("mnTotal")} amount={t("bdPerMonth", { amt: rupees(rowsSum) })} />
              </ul>
            )}
          </Card>
          <AddsUp rows={rowsSum} tile={b.running} okText={ok(b.running)} badText={bad(rowsSum, b.running)} />
          {b.unknown > 0 && <p className="text-xs text-amber-700">{b.unknown === 1 ? t("bdUnknown1") : t("bdUnknown", { n: b.unknown })}</p>}
          <Card title={t("bdPaidT")}>
            {o.cost.spreadRows.length === 0 ? (
              <p className="text-sm text-muted">{t("bdPaidNone")}</p>
            ) : (
              <ul className="divide-y divide-line" data-testid="spread-rows">
                {o.cost.spreadRows.map((r) => (
                  <MRow key={r.id} label={r.vendor ?? categoryText(t, r.category)} sub={t("bdPaidSub", { amt: rupees(r.amount), date: d(r.spentOn), n: r.months })} amount={rupees(r.share)} tone="out" href={`/expenses/${r.id}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(o.cost.spreadTotal)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={o.cost.plain + o.cost.spreadTotal} tile={o.cost.counted} okText={ok(o.cost.counted)} badText={bad(o.cost.plain + o.cost.spreadTotal, o.cost.counted)} />
          <p className="text-xs text-muted">{t("bdNote", { plain: rupees(o.cost.plain), spread: rupees(o.cost.spreadTotal), total: rupees(o.cost.counted) })}</p>
        </div>
      </div>
    );
  }

  // ---- Food ----
  if (kind === "food") {
    const f = o.food;
    const rowsTotal = sum(f.rows.map((r) => r.amount));
    const days = sum(f.people.map((p) => p.days));
    const per = days ? Math.round(rowsTotal / days) : 0;
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnFood")} subtitle={t("mnFoodSub")} />
        <MHero value={rupees(f.perHead)} hint={t("mnFoodFormula", { total: rupees(f.total), days: f.bedDays, per: rupees(f.perHead) })} />
        <div className="space-y-4">
          <Card title={t("mnFoodSpent")}>
            {f.rows.length === 0 ? (
              <p className="text-sm text-muted">{t("cbNothingOut")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {f.rows.map((r) => (
                  <MRow key={r.id} label={categoryText(t, r.category)} sub={`${d(r.spentOn)}${r.vendor ? ` · ${r.vendor}` : ""}`} amount={rupees(r.amount)} tone="out" href={`/expenses/${r.id}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(rowsTotal)} />
              </ul>
            )}
          </Card>
          <Card title={t("mnBedDays")}>
            <ul className="divide-y divide-line" data-testid="bed-days">
              {f.people.map((p) => (
                <MRow key={p.id} label={p.name} amount={t("mnDays", { n: p.days })} href={`/tenants/${p.id}`} />
              ))}
              <MTotal label={t("mnTotal")} amount={t("mnDays", { n: days })} />
            </ul>
          </Card>
          <AddsUp rows={per} tile={f.perHead} okText={t("mnFoodAddsUp", { total: rupees(rowsTotal), days, per: rupees(per) })} badText={bad(per, f.perHead)} />
          <p className="text-xs text-muted">{t("mnFoodNote")}</p>
        </div>
      </div>
    );
  }

  // ---- Revenue leakage ----
  if (kind === "leakage") {
    const L = o.leak;
    const kinds: { k: LeakKind; title: string; total: number }[] = [
      { k: "RENT", title: t("mnLeakRent"), total: L.rent },
      { k: "DEPOSIT", title: t("mnLeakDeposit"), total: L.deposit },
      { k: "OTHER", title: t("mnLeakOther"), total: L.other },
    ];
    const rowsSum = sum(L.rows.map((r) => r.amount));
    const balances = await tenantBalances(owner.id, scope ? { propertyIds: scope } : {});
    const duesTile = sum([...balances.values()].map((b) => b.outstanding));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnLeak")} subtitle={t("mnLeakSub")} />
        <MHero value={rupees(L.total)} tone={L.total ? "warn" : "good"} hint={kinds.map((x) => `${x.title} ${rupees(x.total)}`).join(" · ")} />
        <div className="space-y-4">
          {kinds.map((x) => (
            <Card key={x.k} title={`${x.title} · ${rupees(x.total)}`}>
              {L.rows.filter((r) => r.kind === x.k).length === 0 ? (
                <p className="text-sm font-semibold text-brand-700">✓</p>
              ) : (
                <ul className="divide-y divide-line" data-testid={`leak-${x.k}`}>
                  {L.rows.filter((r) => r.kind === x.k).map((r) => (
                    <MRow key={r.key} label={r.name} sub={`${r.where} · ${r.label} · ${t("mnSince", { date: d(r.since) })}`} amount={rupees(r.amount)} tone="out" href={`/tenants/${r.tenantId}`} />
                  ))}
                </ul>
              )}
            </Card>
          ))}
          {L.left > 0 && <p className="text-sm text-muted" data-testid="leak-left">{t("mnLeakLeft", { amt: rupees(L.left), n: L.leftCount })}</p>}
          <AddsUp rows={rowsSum} tile={duesTile} okText={t("mnLeakTie", { amt: rupees(duesTile) })} badText={bad(rowsSum, duesTile)} />
          <Card title={`${t("mnLeakBelow")} · ${t("mnPerMonth", { amt: rupees(L.discountTotal) })}`}>
            {L.discounts.length === 0 ? (
              <p className="text-sm font-semibold text-brand-700">✓</p>
            ) : (
              <ul className="divide-y divide-line" data-testid="leak-below">
                {L.discounts.map((x) => (
                  <MRow key={x.tenantId} label={x.name} sub={`${x.where} · ${t("mnRoomRate", { room: rupees(x.roomRent), agreed: rupees(x.agreed) })}`} amount={rupees(x.amount)} tone="out" href={`/tenants/${x.tenantId}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(sum(L.discounts.map((x) => x.amount)))} />
              </ul>
            )}
            <p className="mt-2 text-xs text-muted">{t("mnLeakBelowNote")}</p>
          </Card>
        </div>
      </div>
    );
  }

  // ---- Deposits collected this month ----
  if (kind === "depositin") {
    const m = await monthMoney(owner.id, asOf, scope);
    const rows = m.ins.filter((r) => r.dep > 0);
    const rowsSum = sum(rows.map((r) => r.dep));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnDepIn")} subtitle={t("mnDepInSub")} />
        <MHero value={rupees(o.depositIn)} hint={t("mnDepositsHint", { n: rows.length })} />
        <div className="space-y-4">
          <Card title={t("mnDepositsTaken")}>
            {rows.length === 0 ? (
              <p className="text-sm text-muted">—</p>
            ) : (
              <ul className="divide-y divide-line" data-testid="deposits-taken">
                {rows.map((r) => (
                  <MRow key={r.id} label={r.tenant} sub={`${d(r.paidOn)} · ${methodText(t, r.method)}`} amount={rupees(r.dep)} href={`/tenants/${r.tenantId}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(rowsSum)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={rowsSum} tile={o.depositIn} okText={ok(o.depositIn)} badText={bad(rowsSum, o.depositIn)} />
          <p className="text-xs text-muted">{t("mnDepositsTakenNote")}</p>
        </div>
      </div>
    );
  }

  // ---- Profit by property and room ----
  if (kind === "profitability") {
    const P = o.profits;
    const rowsProfit = sum(P.properties.map((p) => p.revenue - p.cost));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnProfitability")} subtitle={t("mnProfitabilitySub")} />
        <MHero value={rupees(o.normalProfit)} tone={o.normalProfit < 0 ? "red" : undefined} hint={t("mnProfitHint", { inAmt: rupees(P.revenue), out: rupees(P.cost) })} />
        <div className="space-y-4">
          <Card title={t("mnLowestRooms")}>
            <ul className="divide-y divide-line" data-testid="lowest-rooms">
              {P.properties.flatMap((p) => p.rooms.filter((r) => r.occupied > 0).map((r) => ({ p, r }))).sort((a, b) => a.r.profit - b.r.profit).slice(0, 3).map(({ p, r }) => (
                <MRow key={r.id} label={`${p.name} · ${r.number}`} sub={`${r.occupied}/${r.beds}`} amount={rupees(r.profit)} tone={r.profit < 0 ? "out" : "in"} href={`/properties/${p.id}`} />
              ))}
            </ul>
          </Card>
          {[...P.properties].sort((a, b) => b.profit - a.profit).map((p) => (
            <Card key={p.id} title={`${p.name} · ${rupees(p.profit)}`} action={<span className="text-xs text-muted">{t("bedsFilled", { occ: p.occupied, beds: p.beds })}</span>}>
              <ul className="divide-y divide-line" data-testid={`pp-${p.id}`}>
                <MRow label={t("mnRevenueShort")} amount={rupees(p.revenue)} tone="in" />
                <MRow label={t("mnOwnCost")} amount={rupees(p.own)} tone="out" />
                <MRow label={t("mnSharedCost")} amount={rupees(p.shared)} tone="out" />
                <MTotal label={t("mnProfit")} amount={rupees(p.revenue - p.own - p.shared)} />
              </ul>
              <p className="mb-1 mt-4 text-sm font-semibold text-brand-900">{t("mnRooms")}</p>
              <ul className="divide-y divide-line">
                {[...p.rooms].sort((a, b) => a.profit - b.profit).map((r) => (
                  <MRow key={r.id} label={`${r.number} · ${r.occupied}/${r.beds}`} sub={`${t("mnRevenueShort")} ${rupees(r.revenue)} · ${t("mnCost")} ${rupees(r.cost)}${r.occupied ? ` · ${t("mnPerBed", { rev: rupees(Math.round(r.revenue / r.occupied)), cost: rupees(Math.round(r.cost / r.occupied)) })}` : ""}`} amount={rupees(r.profit)} tone={r.profit < 0 ? "out" : "in"} href={`/properties/${p.id}`} />
                ))}
                {p.otherRevenue !== 0 && <MRow label={t("mnNotOnRoom")} sub={t("mnNotOnRoomHint")} amount={rupees(p.otherRevenue)} tone="in" />}
                {p.cost - sum(p.rooms.map((r) => r.cost)) !== 0 && <MRow label={t("mnNoOneStaying")} amount={rupees(-(p.cost - sum(p.rooms.map((r) => r.cost))))} tone="out" />}
              </ul>
            </Card>
          ))}
          <AddsUp rows={rowsProfit} tile={o.normalProfit} okText={ok(o.normalProfit)} badText={bad(rowsProfit, o.normalProfit)} />
          <p className="text-xs text-muted">{t("mnProfitabilityNote")}</p>
        </div>
      </div>
    );
  }

  // ---- Unmatched bank credits ----
  if (kind === "unmatched") {
    const U = o.unmatched;
    const rowsSum = sum(U.rows.map((r) => r.amount));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("mnUnmatched")} subtitle={t("mnUnmatchedSub")} />
        <MHero value={rupees(U.total)} tone={U.total ? "warn" : "good"} hint={t("mnUnmatchedHint", { n: U.rows.length })} />
        <div className="space-y-4">
          <Card title={t("mnUnmatched")}>
            {U.rows.length === 0 ? (
              <p className="text-sm font-semibold text-brand-700">✓</p>
            ) : (
              <ul className="divide-y divide-line">
                {U.rows.map((r) => (
                  <MRow key={r.id} label={r.payer ?? "?"} sub={`${d(r.at)}${r.bank ? ` · ${r.bank}` : ""}${r.utr ? ` · ${r.utr}` : ""}`} amount={rupees(r.amount)} tone="in" href="/dashboard" />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(rowsSum)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={rowsSum} tile={U.total} okText={ok(U.total)} badText={bad(rowsSum, U.total)} />
          <Link href="/dashboard" className="btn-primary w-full text-center">
            {t("mnMatchThem")}
          </Link>
        </div>
      </div>
    );
  }

  // ---- Dues ----
  if (kind === "dues") {
    const balances = await tenantBalances(owner.id, scope ? { propertyIds: scope } : {});
    const owing = [...balances.values()].filter((b) => b.outstanding > 0);
    const tile = sum(owing.map((b) => b.outstanding));
    const people = await db.tenant.findMany({ where: { ownerId: owner.id, id: { in: owing.map((b) => b.tenantId) } }, select: { id: true, name: true, status: true, property: { select: { name: true } } } });
    const rows = people
      .map((p) => ({ p, b: balances.get(p.id)! }))
      .sort((a, b) => b.b.outstanding - a.b.outstanding);
    const rowsSum = sum(rows.map((r) => r.b.outstanding));
    return (
      <div className="mx-auto max-w-3xl">
        {sourceLine}
        <PageHeader title={t("pendingDues")} subtitle={t("mnDuesSub")} />
        <MHero value={rupees(tile)} tone={tile ? "warn" : "good"} hint={rows.length === 1 ? t("tenantOne") : t("tenantsN", { n: rows.length })} />
        <div className="space-y-4">
          <Card title={t("mnWhoOwes")}>
            {rows.length === 0 ? (
              <p className="text-sm font-semibold text-brand-700">{t("noDues")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {rows.map(({ p, b }) => (
                  <MRow key={p.id} label={p.name} sub={`${p.property.name}${p.status === "MOVED_OUT" ? ` · ${t("movedOutShort")}` : ""} · ${b.overdueDays === 0 ? t("dueToday") : t("daysOverdue", { n: b.overdueDays })}`} amount={rupees(b.outstanding)} tone="out" href={`/tenants/${p.id}`} />
                ))}
                <MTotal label={t("mnTotal")} amount={rupees(rowsSum)} />
              </ul>
            )}
          </Card>
          <AddsUp rows={rowsSum} tile={tile} okText={ok(tile)} badText={bad(rowsSum, tile)} />
        </div>
      </div>
    );
  }

  // ---- Deposits held ----
  const dep = o.deposits;
  const agg = await db.tenant.aggregate({ where: { ownerId: owner.id, ...inProp, status: { in: ["ACTIVE", "NOTICE"] } }, _sum: { deposit: true } });
  const rowsSum = sum(dep.rows.map((r) => r.deposit));
  const tile = agg._sum.deposit ?? 0;
  return (
    <div className="mx-auto max-w-3xl">
      {sourceLine}
      <PageHeader title={t("mnDeposits")} subtitle={t("mnDepositsSub")} />
      <MHero value={rupees(tile)} hint={t("mnDepositsHint", { n: dep.rows.length })} />
      <div className="space-y-4">
        <Card title={t("mnWhoseDeposit")}>
          <ul className="divide-y divide-line">
            {dep.rows.map((r) => (
              <MRow key={r.id} label={r.name} sub={r.where} amount={rupees(r.deposit)} href={`/tenants/${r.id}`} />
            ))}
            <MTotal label={t("mnTotal")} amount={rupees(rowsSum)} />
          </ul>
        </Card>
        <AddsUp rows={rowsSum} tile={tile} okText={ok(tile)} badText={bad(rowsSum, tile)} />
        <p className="text-xs text-muted">{t("mnDepositsNote")}</p>
      </div>
    </div>
  );
}
