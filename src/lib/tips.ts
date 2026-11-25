/**
 * PG Tips: conclusions an owner can act on, each with a "How big is this?" built from several factors. The factors differ per tip.
 * Pure rules (no database) so they are easy to test; tips-server.ts feeds them real numbers. Messages are keys, translated on screen.
 */
import type { ItemKind } from "./replace-watch";

export type Msg = { key: string; vars?: Record<string, string | number> };
export type FactorKey = "money" | "soon" | "worse" | "people" | "repeats" | "risk" | "beds" | "pattern";
export type Factor = { key: FactorKey; /** 0 to 4 boxes filled. */ n: number; note: Msg };
export type Level = "BIG" | "MEDIUM" | "SMALL";

export type Tip = {
  id: string;
  /** "in": money coming in (earn more). "out": money going out (save money). */
  kind: "in" | "out";
  head: Msg;
  /** The big figure: rupees, or a plain number with its own label. */
  amount: { money: number } | { text: Msg };
  amountLabel: Msg;
  /** An optional line under the figure: what is coming if nothing changes. */
  ahead?: Msg;
  factors: Factor[];
  /** 1 to 3: how sure we are. 3 = from the owner's own records, 2 = partly a guess. */
  sure: { n: number; note: Msg };
  action: Msg;
  /** What goes into a WhatsApp forward: no names, no room numbers. */
  share: Msg;
  /** The page behind it, when there is one. */
  href?: string;
  /** A made-up example shown while the data source is not connected yet. Never forwarded, and gone when the testing phase ends. */
  sample?: boolean;
  score: number;
  level: Level;
  /** For ordering: size and sureness together. */
  rank: number;
};

export const WEIGHT: Record<FactorKey, number> = { risk: 4, money: 3, soon: 3, worse: 2, people: 2, repeats: 2, beds: 1, pattern: 1 };

/** Mostly the weighted average of the factors, but one very high factor (a health risk, say) can lift the whole thing. */
export function scoreFactors(factors: Factor[]): number {
  if (!factors.length) return 0;
  const w = factors.reduce((s, f) => s + WEIGHT[f.key], 0);
  const avg = factors.reduce((s, f) => s + (f.n / 4) * WEIGHT[f.key], 0) / w;
  const max = Math.max(...factors.map((f) => f.n)) / 4;
  return Math.round((0.75 * avg + 0.25 * max) * 100) / 100;
}
export const levelOf = (score: number): Level => (score >= 0.72 ? "BIG" : score >= 0.48 ? "MEDIUM" : "SMALL");

type Core = Omit<Tip, "score" | "level" | "rank">;
function finish(t: Core): Tip {
  const score = scoreFactors(t.factors);
  return { ...t, score, level: levelOf(score), rank: Math.round(score * (0.6 + 0.4 * (t.sure.n / 3)) * 100) / 100 };
}

/** Rupees against a month's rent of the whole PG: under 3% is tiny, over 10% is big. */
export const moneyBoxes = (amount: number, monthlyRent: number): number => {
  const r = monthlyRent > 0 ? amount / monthlyRent : amount > 0 ? 1 : 0;
  return r >= 0.1 ? 4 : r >= 0.06 ? 3 : r >= 0.03 ? 2 : amount > 0 ? 1 : 0;
};
const pctOf = (amount: number, base: number) => (base > 0 ? Math.max(1, Math.round((amount / base) * 100)) : 0);

// ---------- 1. A tenant owes more than the deposit that covers it ----------
export type OverDepositInput = { id: string; name: string; owed: number; deposit: number; monthlyRent: number; noticeInDays: number | null; pgMonthlyRent: number; tenants: number };
export function overDepositTip(i: OverDepositInput): Tip | null {
  const gap = i.owed - i.deposit;
  if (gap < 1000) return null;
  const soon = i.noticeInDays === null ? 1 : i.noticeInDays <= 7 ? 4 : i.noticeInDays <= 21 ? 3 : 2;
  return finish({
    id: `over-${i.id}`, kind: "in",
    head: { key: "tpOverHead", vars: { name: i.name.split(" ")[0], owed: i.owed, deposit: i.deposit } },
    amount: { money: gap }, amountLabel: { key: "tpOverAmt" },
    factors: [
      { key: "money", n: moneyBoxes(gap, i.pgMonthlyRent), note: { key: "tnMoneyPct", vars: { pct: pctOf(gap, i.pgMonthlyRent) } } },
      { key: "soon", n: soon, note: i.noticeInDays === null ? { key: "tnSoonNone" } : { key: "tnSoonNotice", vars: { days: Math.max(0, i.noticeInDays) } } },
      { key: "worse", n: 3, note: { key: "tnWorseNext", vars: { amt: i.monthlyRent } } },
      { key: "people", n: 1, note: { key: "tnPeopleOf", vars: { n: 1, total: Math.max(1, i.tenants) } } },
    ],
    sure: { n: 3, note: { key: "tsRecords" } },
    action: { key: i.noticeInDays === null ? "tpOverAct" : "tpOverActNotice" },
    share: { key: "tpOverShare", vars: { owed: i.owed, deposit: i.deposit } },
    href: "/money/dues",
  });
}

// ---------- 2. A bed has been empty for a long time ----------
export type EmptyBedInput = { id: string; room: string; sharing: number; days: number; rent: number; totalBeds: number; pgMonthlyRent: number; typicalGapDays: number | null };
export function emptyBedTip(i: EmptyBedInput): Tip | null {
  if (i.days < 15) return null;
  const lost = Math.round((i.rent * i.days) / 30);
  const perDay = Math.round(i.rent / 30);
  const factors: Factor[] = [
    { key: "money", n: moneyBoxes(lost, i.pgMonthlyRent), note: { key: "tnMoneyPct", vars: { pct: pctOf(lost, i.pgMonthlyRent) } } },
    { key: "worse", n: i.days >= 60 ? 4 : i.days >= 30 ? 3 : 2, note: { key: "tnWorsePerDay", vars: { amt: perDay } } },
    { key: "beds", n: 1, note: { key: "tnBedsOf", vars: { n: 1, total: Math.max(1, i.totalBeds) } } },
  ];
  if (i.typicalGapDays !== null && i.days > i.typicalGapDays * 2) factors.push({ key: "pattern", n: 3, note: { key: "tnPatternFill", vars: { days: i.typicalGapDays } } });
  return finish({
    id: `empty-${i.id}`, kind: "in",
    head: { key: "tpEmptyHead", vars: { room: i.room, days: i.days } },
    amount: { money: lost }, amountLabel: { key: "tpEmptyAmt" },
    factors, sure: { n: 3, note: { key: "tsRecords" } },
    action: { key: "tpEmptyAct" },
    share: { key: "tpEmptyShare", vars: { days: i.days, amt: lost } },
    href: "/money/vacancy",
  });
}

// ---------- 3. An appliance keeps needing repairs ----------
export type RepairTipInput = { item: ItemKind; room: string | null; repairs: number; spent: number; price: number; pct: number; recent: number; level: "watch" | "replace"; people: number; sharedBy: boolean };
/** If repairs keep costing what they have cost so far: how many more it takes to reach half the price of a new one, or the whole price. */
export function repairsAhead(spent: number, repairs: number, price: number): Msg | undefined {
  if (repairs < 1 || price <= 0 || spent <= 0) return undefined;
  const share = spent / price;
  const target = share < 0.5 ? 0.5 : share < 1 ? 1 : null;
  if (target === null) return undefined;
  const more = Math.max(1, Math.ceil((target * price - spent) / (spent / repairs)));
  const key = target === 0.5 ? (more === 1 ? "tpRepairAheadHalf1" : "tpRepairAheadHalfN") : more === 1 ? "tpRepairAheadFull1" : "tpRepairAheadFullN";
  return { key, vars: { n: more } };
}

export function repairTip(i: RepairTipInput): Tip {
  const spentBoxes = i.pct >= 70 ? 4 : i.pct >= 50 ? 3 : i.pct >= 30 ? 2 : 1;
  return finish({
    id: `repair-${i.item}-${i.room ?? "all"}`, kind: "out",
    head: { key: "tpRepairHead", vars: { item: i.item, room: i.room ?? "" } },
    amount: { money: i.spent }, amountLabel: { key: "tpRepairAmt", vars: { n: i.repairs, price: i.price } },
    ahead: repairsAhead(i.spent, i.repairs, i.price),
    factors: [
      { key: "money", n: spentBoxes, note: { key: "tnSpentShare", vars: { pct: Math.min(i.pct, 100) } } },
      { key: "soon", n: i.level === "replace" ? 4 : i.recent >= 3 ? 3 : 2, note: { key: "tnRecent", vars: { n: i.recent } } },
      { key: "repeats", n: i.repairs >= 4 ? 4 : i.repairs === 3 ? 3 : 2, note: { key: "tnRepeats", vars: { n: i.repairs } } },
      { key: "people", n: i.people >= 10 ? 4 : i.people >= 5 ? 3 : i.people >= 2 ? 2 : 1, note: { key: i.sharedBy ? "tnPeopleShare" : "tnPeopleRoom", vars: { n: i.people } } },
    ],
    sure: { n: 2, note: { key: "tsEstimate" } },
    action: { key: i.level === "replace" ? "tpRepairActNow" : "tpRepairAct" },
    share: { key: "tpRepairShare", vars: { amt: i.spent, price: i.price } },
    href: "/complaints",
  });
}

// ---------- 4. A routine job is long overdue ----------
export type JobTipInput = { id: string; title: string; overdueDays: number; everyDays: number; cost: number | null; people: number; risk: number; pgMonthlyRent: number };
/** How much the neglected job can hurt people (0 to 4), read from what the job is called. */
export function jobRisk(title: string): number {
  const s = title.toLowerCase();
  if (/(tank|drinking|ro\b|purifier|fire|extinguisher|gas|lpg|cylinder|electrical|earthing|wiring|lift|septic|sewage|drain)/.test(s)) return 4;
  if (/(pest|cockroach|termite|generator|inverter|water|kitchen|deep clean)/.test(s)) return 3;
  return 1;
}
export function jobTip(i: JobTipInput): Tip | null {
  if (i.overdueDays < 14) return null;
  const factors: Factor[] = [
    { key: "money", n: i.cost ? moneyBoxes(i.cost, i.pgMonthlyRent) : 1, note: i.cost ? { key: "tnMoneyPct", vars: { pct: pctOf(i.cost, i.pgMonthlyRent) } } : { key: "tnSmallBill" } },
    { key: "risk", n: i.risk, note: { key: i.risk >= 3 ? "tnRiskHigh" : "tnRiskLow" } },
    { key: "people", n: i.people >= 15 ? 4 : i.people >= 8 ? 3 : i.people >= 3 ? 2 : 1, note: { key: "tnPeopleAll", vars: { n: i.people } } },
    { key: "soon", n: i.overdueDays >= 60 ? 4 : i.overdueDays >= 30 ? 3 : 2, note: { key: "tnOverdue", vars: { days: i.overdueDays } } },
  ];
  return finish({
    id: `job-${i.id}`, kind: "out",
    head: { key: "tpJobHead", vars: { what: i.title, every: i.everyDays } },
    amount: { text: { key: "tpJobDays", vars: { days: i.overdueDays } } }, amountLabel: { key: "tpJobAmt" },
    factors, sure: { n: 3, note: { key: "tsSchedule" } },
    action: { key: "tpJobAct" },
    share: { key: "tpJobShare", vars: { days: i.overdueDays } },
    href: "/maintenance",
  });
}

/** Strongest first, only the ones that are sure enough, at most `max`. */
export function rankTips(tips: (Tip | null)[], max = 8): Tip[] {
  return tips.filter((t): t is Tip => !!t && t.sure.n >= 2).sort((a, b) => b.rank - a.rank || b.score - a.score).slice(0, max);
}
