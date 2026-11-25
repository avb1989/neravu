/**
 * Vegetable prices from the daily market (mandi) figures, turned into what a PG actually pays.
 * Mandi prices are wholesale and per quintal (100 kg). What a PG buys at is a shop or vendor price, which is higher: transport and
 * handling, the shopkeeper's margin, and the vegetables that spoil before they are sold. So two numbers come out: the wholesale
 * price, and an estimated fair shop price (a range). The sums stay here and are never shown to the owner. All of it is an estimate.
 */

export type MandiRow = { state: string; district: string; market: string; commodity: string; variety: string; grade: string; date: string; minQ: number; maxQ: number; modalQ: number };

/** The records of an API answer as plain rows. Rows with no usable price or date are dropped. */
export function parseMandi(json: unknown): MandiRow[] {
  const recs = (json as { records?: unknown })?.records;
  if (!Array.isArray(recs)) return [];
  const out: MandiRow[] = [];
  for (const r of recs as Record<string, unknown>[]) {
    const num = (v: unknown) => (typeof v === "number" ? v : Number(String(v ?? "").replace(/,/g, "")));
    const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(r.arrival_date ?? ""));
    const modal = num(r.modal_price);
    if (!d || !Number.isFinite(modal) || modal <= 0) continue;
    const date = `${d[3]}-${d[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`;
    out.push({
      state: String(r.state ?? ""), district: String(r.district ?? ""), market: String(r.market ?? ""), commodity: String(r.commodity ?? ""),
      variety: String(r.variety ?? ""), grade: String(r.grade ?? ""), date, minQ: num(r.min_price), maxQ: num(r.max_price), modalQ: modal,
    });
  }
  return out;
}

export type Veg = "ONION" | "TOMATO" | "POTATO" | "TUR_DAL";
type VegInfo = {
  /** How the market data spells it. */
  api: string;
  /** Words a bill might use, in the four languages. */
  words: string[];
  /** Prices per kg outside this band are data errors (a wrong unit, a typing slip), and are ignored. */
  band: [number, number];
  /** Transport and handling, as a share of the wholesale price. */
  logistics: number;
  /** The shopkeeper's margin, low and high. */
  margin: [number, number];
  /** The share that spoils before it is sold: the shop recovers it in the price. Perishable vegetables lose more. */
  waste: number;
};

export const VEGS: Record<Veg, VegInfo> = {
  ONION: { api: "Onion", words: ["onion", "pyaz", "pyaaz", "ಈರುಳ್ಳಿ", "ఉల్లిపాయ", "ఉల్లి", "प्याज"], band: [8, 150], logistics: 0.08, margin: [0.12, 0.25], waste: 0.05 },
  TOMATO: { api: "Tomato", words: ["tomato", "tamatar", "ಟೊಮೆಟೊ", "ಟೊಮ್ಯಾಟೊ", "టమోటా", "టమాటా", "टमाटर"], band: [6, 200], logistics: 0.08, margin: [0.15, 0.3], waste: 0.12 },
  // Spelling in the market data is to be confirmed against the portal; until it matches, only the example card uses tur dal.
  TUR_DAL: { api: "Arhar Dal(Tur Dal)", words: ["tur dal", "toor dal", "tuvar dal", "arhar dal", "thuvaram paruppu", "ತೊಗರಿ ಬೇಳೆ", "కందిపప్పు", "तुअर दाल", "अरहर दाल"], band: [60, 260], logistics: 0.05, margin: [0.08, 0.15], waste: 0.01 },
  POTATO: { api: "Potato", words: ["potato", "aloo", "alu", "ಆಲೂಗಡ್ಡೆ", "బంగాళదుంప", "आलू"], band: [8, 120], logistics: 0.07, margin: [0.12, 0.22], waste: 0.04 },
};
export const VEG_LIST = Object.keys(VEGS) as Veg[];

/** Which vegetable a bill line is about, or null. Latin words must stand alone; other scripts may sit anywhere in the text. */
export function matchVeg(name: string): Veg | null {
  const s = name.normalize("NFC").toLowerCase();
  for (const v of VEG_LIST) {
    for (const w of VEGS[v].words) {
      if (/^[a-z ]+$/.test(w) ? new RegExp(`(^|[^a-z])${w}s?($|[^a-z])`).test(s) : s.includes(w)) return v;
    }
  }
  return null;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export type Wholesale = { perKg: number; markets: number; date: string };

/**
 * The wholesale price per kg: the middle of what the markets charged for this vegetable. Prices that cannot be real are thrown away first
 * (the data has some: an onion at ₹0.12 a quintal), then any far from the rest. Needs at least `minMarkets` markets, or there is no number.
 */
export function wholesalePerKg(rows: MandiRow[], veg: Veg, minMarkets = 3): Wholesale | null {
  const info = VEGS[veg];
  const mine = rows
    .filter((r) => r.commodity.trim().toLowerCase() === info.api.toLowerCase())
    .map((r) => ({ kg: r.modalQ / 100, market: r.market, date: r.date }))
    .filter((r) => r.kg >= info.band[0] && r.kg <= info.band[1]);
  if (mine.length < minMarkets) return null;
  const mid = median(mine.map((r) => r.kg));
  const kept = mine.filter((r) => r.kg >= mid / 2.5 && r.kg <= mid * 2.5);
  const markets = new Set(kept.map((r) => r.market)).size;
  if (markets < minMarkets) return null;
  return { perKg: Math.round(median(kept.map((r) => r.kg)) * 10) / 10, markets, date: kept.map((r) => r.date).sort().at(-1)! };
}

export type ShopPrice = { low: number; high: number };

/** What a fair shop price looks like for a given wholesale price: R = W x (1 + logistics) x (1 + margin) / (1 - waste), as a range over the margin. */
export function shopPriceRange(veg: Veg, wholesaleKg: number): ShopPrice {
  const v = VEGS[veg];
  const at = (m: number) => (wholesaleKg * (1 + v.logistics) * (1 + m)) / (1 - v.waste);
  return { low: Math.round(at(v.margin[0])), high: Math.round(at(v.margin[1])) };
}

export type BillLine = { name: string; quantity: number; amount: number };

/** What the PG paid per kg for a vegetable over some bills, and how many kg that was. Needs a fair amount bought, or no number. */
export function paidPerKg(lines: BillLine[], veg: Veg, minKg = 5): { perKg: number; kg: number; buys: number } | null {
  const mine = lines.filter((l) => matchVeg(l.name) === veg && l.quantity > 0 && l.amount > 0);
  const kg = mine.reduce((s, l) => s + l.quantity, 0);
  if (kg < minKg) return null;
  return { perKg: Math.round((mine.reduce((s, l) => s + l.amount, 0) / kg) * 10) / 10, kg, buys: mine.length };
}
