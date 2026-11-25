/**
 * PG Tips that come from outside the PG: the weather forecast and the time of year. Pure rules, like tips.ts.
 * The owner is never shown where an outside fact came from; they see the fact, what it means for their PG and what to do.
 * (The sources are written down in docs/INSIGHT-SOURCES.md, for us.)
 */
import { levelOf, moneyBoxes, repairTip, scoreFactors, type Factor, type Tip } from "./tips";
import { shopPriceRange, type Veg } from "./mandi";

export type Day = { date: string; max: number; min: number; rain: number };
export type Signals = { heat: { startsIn: number; max: number } | null; rain: { startsIn: number; mm: number } | null };

/** The hottest stretch in the next 7 days, and the first heavy rain in the next 3. */
export function forecastSignals(days: Day[], heatAt = 34, rainAt = 20): Signals {
  const week = days.slice(0, 7);
  const hot = week.findIndex((d) => d.max >= heatAt);
  const wet = days.slice(0, 3).findIndex((d) => d.rain >= rainAt);
  return {
    heat: hot >= 0 ? { startsIn: hot, max: Math.round(Math.max(...week.map((d) => d.max))) } : null,
    rain: wet >= 0 ? { startsIn: wet, mm: Math.round(days[wet].rain) } : null,
  };
}

const soonBoxes = (startsIn: number) => (startsIn <= 1 ? 4 : startsIn <= 3 ? 3 : 2);
const peopleBoxes = (n: number) => (n >= 15 ? 4 : n >= 8 ? 3 : n >= 3 ? 2 : 1);

function finish(t: Omit<Tip, "score" | "level" | "rank">): Tip {
  const score = scoreFactors(t.factors);
  return { ...t, score, level: levelOf(score), rank: Math.round(score * (0.6 + 0.4 * (t.sure.n / 3)) * 100) / 100 };
}

// ---------- A hot spell is coming and the PG has ACs ----------
export type HeatInput = { city: string; startsIn: number; max: number; acs: number; acRepairs: number; tenants: number };
export function heatTip(i: HeatInput): Tip | null {
  if (i.acs < 1) return null;
  const factors: Factor[] = [
    { key: "soon", n: soonBoxes(i.startsIn), note: { key: "tnSoonDays", vars: { startsIn: i.startsIn } } },
    { key: "people", n: peopleBoxes(i.tenants), note: { key: "tnPeopleOf", vars: { n: i.tenants, total: i.tenants } } },
  ];
  if (i.acRepairs >= 1) factors.push({ key: "repeats", n: i.acRepairs >= 3 ? 4 : i.acRepairs === 2 ? 3 : 2, note: { key: "tnAcRepairs", vars: { n: i.acRepairs } } });
  return finish({
    id: `heat-${i.city}`, kind: "out",
    head: { key: "tpHeatHead", vars: { city: i.city, max: i.max, startsIn: i.startsIn } },
    amount: { text: { key: "tpDegrees", vars: { max: i.max } } }, amountLabel: { key: "tpHeatAmt" },
    factors, sure: { n: i.startsIn <= 3 ? 3 : 2, note: { key: "tsForecast" } },
    action: { key: "tpHeatAct", vars: { acs: i.acs } },
    share: { key: "tpHeatShare", vars: { max: i.max } },
    href: "/maintenance",
  });
}

// ---------- Heavy rain is coming ----------
export type RainInput = { city: string; startsIn: number; mm: number; leaks: number; tenants: number };
export function rainTip(i: RainInput): Tip {
  const factors: Factor[] = [
    { key: "soon", n: soonBoxes(i.startsIn), note: { key: "tnSoonDays", vars: { startsIn: i.startsIn } } },
    { key: "risk", n: i.mm >= 50 ? 4 : 3, note: { key: "tnRainRisk", vars: { mm: i.mm } } },
    { key: "people", n: peopleBoxes(i.tenants), note: { key: "tnPeopleOf", vars: { n: i.tenants, total: i.tenants } } },
  ];
  if (i.leaks >= 1) factors.push({ key: "repeats", n: i.leaks >= 3 ? 4 : i.leaks === 2 ? 3 : 2, note: { key: "tnLeaks", vars: { n: i.leaks } } });
  return finish({
    id: `rain-${i.city}`, kind: "out",
    head: { key: "tpRainHead", vars: { city: i.city, mm: i.mm, startsIn: i.startsIn } },
    amount: { text: { key: "tpMm", vars: { mm: i.mm } } }, amountLabel: { key: "tpRainAmt" },
    factors, sure: { n: i.startsIn <= 2 ? 3 : 2, note: { key: "tsForecast" } },
    action: { key: "tpRainAct" },
    share: { key: "tpRainShare" },
    href: "/complaints",
  });
}

// ---------- Admissions season is coming and beds are empty ----------
export type SeasonInput = { now: Date; vacantBeds: number; vacantRent: number; totalBeds: number; pgMonthlyRent: number };
/** Students and new joiners look for a place in June to August, so the weeks before are the time to fill beds. */
export function seasonTip(i: SeasonInput): Tip | null {
  const m = i.now.getUTCMonth() + 1; // March to May
  if (m < 3 || m > 5 || i.vacantBeds < 1) return null;
  const june = Date.UTC(i.now.getUTCFullYear(), 5, 1);
  const weeks = Math.max(1, Math.ceil((june - i.now.getTime()) / (7 * 86400000)));
  return finish({
    id: "season-join", kind: "in",
    head: { key: "tpSeasonHead", vars: { weeks } },
    amount: { text: { key: "tpBedsN", vars: { n: i.vacantBeds } } }, amountLabel: { key: "tpSeasonAmt", vars: { amt: i.vacantRent } },
    factors: [
      { key: "soon", n: weeks <= 3 ? 4 : weeks <= 6 ? 3 : 2, note: { key: "tnWeeks", vars: { weeks } } },
      { key: "money", n: moneyBoxes(i.vacantRent, i.pgMonthlyRent), note: { key: "tnMoneyPct", vars: { pct: i.pgMonthlyRent > 0 ? Math.max(1, Math.round((i.vacantRent / i.pgMonthlyRent) * 100)) : 0 } } },
      { key: "beds", n: Math.min(4, Math.max(1, Math.round((i.vacantBeds / Math.max(1, i.totalBeds)) * 8))), note: { key: "tnBedsOf", vars: { n: i.vacantBeds, total: i.totalBeds } } },
    ],
    sure: { n: 2, note: { key: "tsSeason" } },
    action: { key: "tpSeasonAct" },
    share: { key: "tpSeasonShare" },
    href: "/properties",
  });
}

// ---------- Examples for the tips that need a data connection we do not have yet ----------
/** Example cards with made-up numbers, shown only while the app is in its testing phase, shown like any other card. */
export function sampleOutsideTips(without: string[] = []): Tip[] {
  const mk = (t: Omit<Tip, "score" | "level" | "rank" | "sample">): Tip => ({ ...finish(t), sample: true, rank: -1 });
  return [
    // The repair-or-replace example: an AC with 3 repairs. Shown only until the owner has a real AC card.
    { ...repairTip({ item: "AC", room: "201", repairs: 3, spent: 11500, price: 38000, pct: 30, recent: 3, level: "watch", people: 2, sharedBy: false }), id: "sample-ac", sample: true, rank: -1 },
    mk({
      id: "sample-gas", kind: "out",
      head: { key: "tpSg2Head", vars: { rise: 50 } }, amount: { money: 100 }, amountLabel: { key: "tpSg2Amt" },
      factors: [
        { key: "money", n: 1, note: { key: "tnSmallBill" } },
        { key: "repeats", n: 3, note: { key: "tnSgMonthly" } },
        { key: "soon", n: 2, note: { key: "tnSgWeek" } },
      ],
      sure: { n: 2, note: { key: "tsMarketEst" } }, action: { key: "tpSg2Act" }, share: { key: "tpSg2Act" }, href: "/expenses",
    }),
    mk({
      id: "sample-power", kind: "out",
      head: { key: "tpSg3Head" }, amount: { money: 1800 }, amountLabel: { key: "tpSg3Amt" },
      factors: [
        { key: "money", n: 2, note: { key: "tnMoneyPct", vars: { pct: 1 } } },
        { key: "soon", n: 2, note: { key: "tnWeeks", vars: { weeks: 6 } } },
        { key: "people", n: 4, note: { key: "tnPeopleAll", vars: { n: 22 } } },
        { key: "repeats", n: 3, note: { key: "tnSgMonthly" } },
      ],
      sure: { n: 2, note: { key: "tsMarketEst" } }, action: { key: "tpSg3Act" }, share: { key: "tpSg3Act" }, href: "/electricity",
    }),
    mk({
      id: "sample-rent", kind: "in",
      head: { key: "tpSg4Head", vars: { market: 9500, paid: 9000 } }, amount: { money: 500 }, amountLabel: { key: "tpSg4Amt" },
      factors: [
        { key: "money", n: 2, note: { key: "tnMoneyPct", vars: { pct: 3 } } },
        { key: "beds", n: 2, note: { key: "tnBedsOf", vars: { n: 8, total: 20 } } },
        { key: "pattern", n: 2, note: { key: "tnSgNearby" } },
      ],
      sure: { n: 1, note: { key: "tsFewPgs" } }, action: { key: "tpSg4Act", vars: { market: 9500 } }, share: { key: "tpSg4Act", vars: { market: 9500 } }, href: "/properties",
    }),
  ].filter((t) => !without.includes(t.id));
}

// ---------- Groceries: what the PG pays against the market ----------
export type GroceryInput = {
  veg: Veg;
  /** What the PG paid per kg, and how many kg it bought in the last two months, in how many buys. */
  paidKg: number;
  kg: number;
  buys: number;
  /** The wholesale price per kg, and a fair range for a shop (see mandi.ts). */
  wholesaleKg: number;
  shopLow: number;
  shopHigh: number;
  /** The wholesale price comes from nearby states, not the PG's own. */
  near: boolean;
  tenants: number;
  pgMonthlyRent: number;
};
export const GROCERY_MIN_SAVING = 300;
/** Speaks only when the PG pays clearly more than a fair shop price: over the top of the range by 10%, and worth at least a few hundred rupees a month. */
export function groceryTip(i: GroceryInput): Tip | null {
  if (i.paidKg <= i.shopHigh * 1.1) return null;
  const perMonth = Math.round(((i.paidKg - i.shopHigh) * i.kg) / 2);
  if (perMonth < GROCERY_MIN_SAVING) return null;
  return finish({
    id: `grocery-${i.veg}`, kind: "out",
    head: { key: "tpGroceryHead", vars: { veg: i.veg, paid: i.paidKg, low: i.shopLow, high: i.shopHigh } },
    amount: { money: perMonth }, amountLabel: { key: "tpGroceryAmt" },
    ahead: { key: "tpGroceryWholesale", vars: { wholesale: i.wholesaleKg } },
    factors: [
      { key: "money", n: moneyBoxes(perMonth, i.pgMonthlyRent), note: { key: "tnMoneyPct", vars: { pct: i.pgMonthlyRent > 0 ? Math.max(1, Math.round((perMonth / i.pgMonthlyRent) * 100)) : 0 } } },
      { key: "repeats", n: i.buys >= 6 ? 4 : i.buys >= 3 ? 3 : 2, note: { key: "tnBuys", vars: { n: i.buys } } },
    ],
    sure: { n: 2, note: { key: i.near ? "tsMandiNear" : "tsMandiState" } },
    action: { key: "tpGroceryAct", vars: { fair: i.shopHigh } },
    share: { key: "tpGroceryShare", vars: { veg: i.veg, paid: i.paidKg, low: i.shopLow, high: i.shopHigh, wholesale: i.wholesaleKg, amt: perMonth } },
    href: "/expenses",
  });
}

/** What a sample groceries card assumes when today's market price is not available: the wholesale price a kg, and a made-up price the PG paid against the shop's top price. */
const SAMPLE_GROCERY: Partial<Record<Veg, { wholesale: number; over: number; kg: number; buys: number }>> = {
  ONION: { wholesale: 44, over: 1.2, kg: 120, buys: 4 },
  TUR_DAL: { wholesale: 118, over: 1.2, kg: 60, buys: 3 },
};
/** Example groceries cards (onion and tur dal), shown in the testing phase. They use today's wholesale price when there is one, the assumed one otherwise. */
export function sampleGroceryTips(live: Partial<Record<Veg, { perKg: number; near: boolean }>>, ctx: { tenants: number; pgMonthlyRent: number }, without: string[] = []): Tip[] {
  const out: Tip[] = [];
  for (const [veg, a] of Object.entries(SAMPLE_GROCERY) as [Veg, NonNullable<(typeof SAMPLE_GROCERY)[Veg]>][]) {
    if (without.includes(veg)) continue;
    const w = live[veg]?.perKg ?? a.wholesale;
    const r = shopPriceRange(veg, w);
    const t = groceryTip({ veg, paidKg: Math.round(r.high * a.over), kg: a.kg, buys: a.buys, wholesaleKg: w, shopLow: r.low, shopHigh: r.high, near: live[veg]?.near ?? false, tenants: ctx.tenants, pgMonthlyRent: ctx.pgMonthlyRent });
    if (t) out.push({ ...t, id: `sample-grocery-${veg}`, sample: true, rank: -1 });
  }
  return out;
}
