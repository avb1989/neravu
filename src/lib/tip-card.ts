import type { Msg, Tip } from "./tips";

/** What a shared tip card says: one emoji, one category, and two or three short bullets. Nothing here names a person or a room. */
export type CardSpec = { emoji: string; cat: string; bullets: Msg[] };

const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

/** The card for a tip, worked out from the tip's own figures. The id says what kind of tip it is. */
export function cardSpec(x: Tip): CardSpec {
  const v: Record<string, string | number> = { ...x.head.vars, ...x.amountLabel.vars, ...x.share.vars };
  const kind = x.id.replace(/^sample-/, "").split("-")[0];
  const money = "money" in x.amount ? x.amount.money : 0;
  switch (kind) {
    case "over":
      return { emoji: "💰", cat: "scCat_TENANTS", bullets: [{ key: "scB_overOwes", vars: { owed: num(v.owed) } }, { key: "scB_overDeposit", vars: { deposit: num(v.deposit) } }, { key: "scB_overLoss", vars: { gap: money } }] };
    case "empty":
      return { emoji: "🛏️", cat: "scCat_VACANCY", bullets: [{ key: "scB_emptyDays", vars: { days: num(v.days) } }, { key: "scB_emptyLost", vars: { amt: num(v.amt) || money } }, { key: "scB_emptyAct" }] };
    case "ac": // the repair example
    case "repair":
      return { emoji: "🔧", cat: "scCat_REPAIRS", bullets: [{ key: "scB_repairSpent", vars: { item: String(v.item ?? ""), amt: num(v.amt) } }, { key: "scB_repairNew", vars: { item: String(v.item ?? ""), price: num(v.price) } }, ...(x.ahead ? [x.ahead] : [])] };
    case "job":
      return { emoji: "🧰", cat: "scCat_UPKEEP", bullets: [{ key: "scB_jobLate", vars: { what: String(v.what ?? ""), days: num(v.days) } }, { key: "scB_jobAct" }] };
    case "heat":
      return { emoji: "🌡️", cat: "scCat_WEATHER", bullets: [{ key: "scB_heatMax", vars: { max: num(v.max) } }, { key: "scB_heatAct" }] };
    case "rain":
      return { emoji: "🌧️", cat: "scCat_WEATHER", bullets: [{ key: "scB_rainMm", vars: { mm: num(v.mm) } }, { key: "scB_rainAct" }] };
    case "season":
      return { emoji: "📅", cat: "scCat_SEASON", bullets: [{ key: "scB_seasonWeeks", vars: { weeks: num(v.weeks) } }, { key: "scB_seasonEmpty", vars: { amt: num(v.amt) } }, { key: "scB_seasonAct" }] };
    case "grocery":
      return {
        emoji: ({ ONION: "🧅", TOMATO: "🍅", POTATO: "🥔", TUR_DAL: "🫘" } as Record<string, string>)[String(v.veg)] ?? "🛒",
        cat: "scCat_GROCERIES",
        bullets: [{ key: "scB_groceryPaid", vars: { veg: String(v.veg), paid: num(v.paid) } }, { key: "scB_groceryFair", vars: { low: num(v.low), high: num(v.high) } }, { key: "scB_groceryWhole", vars: { wholesale: num(v.wholesale) } }],
      };
    case "gas":
      return { emoji: "🔥", cat: "scCat_GAS", bullets: [{ key: "scB_gasRise", vars: { rise: num(v.rise) } }, { key: "scB_gasAct" }] };
    case "power":
      return { emoji: "⚡", cat: "scCat_POWER", bullets: [{ key: "scB_powerRate" }, { key: "scB_powerAct" }] };
    case "rent":
      return { emoji: "🏠", cat: "scCat_RENT", bullets: [{ key: "scB_rentMarket", vars: { market: num(v.market) } }, { key: "scB_rentYours", vars: { paid: num(v.paid) } }, { key: "scB_rentAct", vars: { market: num(v.market) } }] };
    default:
      return { emoji: "💡", cat: "scCat_TIP", bullets: [x.action] };
  }
}
