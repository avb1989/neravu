/**
 * Repair or replace? The owner's question about any appliance is money: "I have spent X repairing this. A new one costs Y."
 * This reads repair complaints (title, details, voice note text, in English, Kannada, Telugu or Hindi), finds which appliance each
 * one is about, adds up what was spent on it, and warns BEFORE the repairs cost more than a new one.
 * Prices are typical new prices in India: estimates, shown as estimates.
 */

export type ItemKind = "AC" | "FAN" | "FRIDGE" | "GEYSER" | "RO" | "WASHER" | "PUMP" | "INVERTER" | "TV" | "INDUCTION" | "ROUTER";

type ItemInfo = {
  /** Typical price of a new one, rupees. */
  price: number;
  /** A typical repair bill, used when a complaint has no cost written yet. */
  repair: number;
  /** Words (any of the four languages) that name it. Latin words are matched as whole words, other scripts anywhere in the text. */
  words: string[];
};

export const ITEMS: Record<ItemKind, ItemInfo> = {
  AC: { price: 38000, repair: 2500, words: ["ac", "a/c", "a.c", "air conditioner", "air conditioning", "aircon", "split ac", "ಎಸಿ", "ಏಸಿ", "ఏసీ", "ఎసి", "एसी", "ए.सी", "ए सी"] },
  WASHER: { price: 14000, repair: 1500, words: ["washing machine", "washer", "ವಾಷಿಂಗ್ ಮೆಷಿನ್", "వాషింగ్ మెషిన్", "वाशिंग मशीन", "वॉशिंग मशीन"] },
  FRIDGE: { price: 15000, repair: 2200, words: ["fridge", "refrigerator", "freezer", "ಫ್ರಿಡ್ಜ್", "ಫ್ರಿಜ್", "ರೆಫ್ರಿಜರೇಟರ್", "ఫ్రిజ్", "ఫ్రిడ్జ్", "రిఫ్రిజిరేటర్", "फ्रिज", "फ्रिज़", "रेफ्रिजरेटर"] },
  GEYSER: { price: 7500, repair: 1200, words: ["geyser", "water heater", "heater", "ಗೀಸರ್", "ಗೀಜರ್", "ವಾಟರ್ ಹೀಟರ್", "గీజర్", "వాటర్ హీటర్", "गीजर", "गिजर", "वाटर हीटर", "हीटर"] },
  RO: { price: 12000, repair: 1000, words: ["ro", "water purifier", "purifier", "aquaguard", "water filter", "ಆರ್‌ಒ", "ಪ್ಯೂರಿಫೈಯರ್", "ವಾಟರ್ ಫಿಲ್ಟರ್", "ఆర్వో", "ప్యూరిఫైయర్", "వాటర్ ఫిల్టర్", "आरओ", "प्यूरीफायर", "वाटर फिल्टर"] },
  PUMP: { price: 7000, repair: 1500, words: ["water pump", "pump", "motor", "ಮೋಟಾರ್", "ಪಂಪ್", "మోటార్", "మోటర్", "పంప్", "मोटर", "पंप"] },
  INVERTER: { price: 18000, repair: 2500, words: ["inverter", "ups", "ಇನ್ವರ್ಟರ್", "ఇన్వర్టర్", "इन्वर्टर", "इनवर्टर"] },
  TV: { price: 14000, repair: 2500, words: ["tv", "t.v", "television", "ಟಿವಿ", "టీవీ", "टीवी", "टी वी"] },
  INDUCTION: { price: 3500, repair: 600, words: ["induction", "cooktop", "ಇಂಡಕ್ಷನ್", "ఇండక్షన్", "इंडक्शन"] },
  ROUTER: { price: 2000, repair: 500, words: ["router", "modem", "ರೂಟರ್", "రూటర్", "राउटर"] },
  FAN: { price: 2800, repair: 450, words: ["fan", "ceiling fan", "ಫ್ಯಾನ್", "ఫ్యాన్", "पंखा", "फैन"] },
};

/** Order matters: the more specific appliance is tried first ("water heater" before "water pump", "washing machine" before "machine"). */
const ORDER: ItemKind[] = ["WASHER", "GEYSER", "RO", "FRIDGE", "AC", "INVERTER", "INDUCTION", "ROUTER", "PUMP", "TV", "FAN"];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const latin = (w: string) => /^[a-z0-9 ./]+$/.test(w);
const MATCHERS = ORDER.map((kind) => ({
  kind,
  test: ITEMS[kind].words.map((w) => (latin(w) ? new RegExp(`(^|[^a-z0-9])${esc(w)}($|[^a-z0-9])`) : { test: (s: string) => s.includes(w) })),
}));

/** Which appliance is this repair about? Null when it is about something else (a tap, a door, the Wi-Fi line). */
export function detectItem(...texts: (string | null | undefined)[]): ItemKind | null {
  const s = texts.filter(Boolean).join(" \n ").normalize("NFC").toLowerCase();
  if (!s.trim()) return null;
  for (const m of MATCHERS) if (m.test.some((t) => t.test(s))) return m.kind;
  return null;
}

/** "Room 204", "room no. 12", "rm 5": a room named in the words, when the complaint has no room of its own. */
export function roomFromText(...texts: (string | null | undefined)[]): string | null {
  const m = /\b(?:room|rm)\s*(?:no\.?|number|#)?\s*([a-z]?\d{1,4}[a-z]?)\b/i.exec(texts.filter(Boolean).join(" "));
  return m ? m[1].toUpperCase() : null;
}

export type RepairInput = {
  id: string;
  propertyId: string | null;
  room: string | null;
  title: string;
  details: string | null;
  transcript: string | null;
  translatedTranscript: string | null;
  cost: number | null;
  createdAt: Date;
};

export type Level = "watch" | "replace";
export type WatchRow = {
  item: ItemKind;
  propertyId: string | null;
  room: string | null;
  repairs: number;
  spent: number;
  /** True when part of the spent figure is a typical bill, because no cost was written down. */
  estimated: boolean;
  price: number;
  /** Spent as a share of a new one's price, 0 to 100 and more. */
  pct: number;
  level: Level;
  /** Repairs inside the last 120 days. */
  recent: number;
};

export const WATCH_AT = 0.4;
export const REPLACE_AT = 0.7;
const DAY = 24 * 60 * 60 * 1000;

/** Only the appliances that have crossed a line, the ones costing the most first. Everything else stays quiet. */
export function replaceWatch(repairs: RepairInput[], now = new Date(), prices: Partial<Record<ItemKind, number>> = {}): WatchRow[] {
  const groups = new Map<string, { item: ItemKind; propertyId: string | null; room: string | null; list: { cost: number; est: boolean; at: Date }[] }>();
  for (const r of repairs) {
    if (now.getTime() - r.createdAt.getTime() > 365 * DAY) continue;
    const item = detectItem(r.title, r.details, r.translatedTranscript, r.transcript);
    if (!item) continue;
    const room = r.room ?? roomFromText(r.title, r.details, r.translatedTranscript);
    const key = [item, r.propertyId ?? "-", room ?? "-"].join("|");
    const g = groups.get(key) ?? { item, propertyId: r.propertyId, room, list: [] };
    const known = typeof r.cost === "number" && r.cost > 0;
    g.list.push({ cost: known ? r.cost! : ITEMS[item].repair, est: !known, at: r.createdAt });
    groups.set(key, g);
  }
  const rows: WatchRow[] = [];
  for (const g of groups.values()) {
    const price = prices[g.item] && prices[g.item]! > 0 ? prices[g.item]! : ITEMS[g.item].price;
    const spent = g.list.reduce((s, x) => s + x.cost, 0);
    const recent = g.list.filter((x) => now.getTime() - x.at.getTime() <= 120 * DAY).length;
    const within180 = g.list.filter((x) => now.getTime() - x.at.getTime() <= 180 * DAY).length;
    const share = spent / price;
    // Watch: a good part of a new one is already spent, or it keeps breaking (3 times in 4 months, or 3 times in a year with a fair amount spent).
    const keepsBreaking = recent >= 3 || (g.list.length >= 3 && share >= 0.25);
    const level: Level | null = share >= REPLACE_AT || within180 >= 4 ? "replace" : share >= WATCH_AT || keepsBreaking ? "watch" : null;
    if (!level) continue;
    rows.push({ item: g.item, propertyId: g.propertyId, room: g.room, repairs: g.list.length, spent, estimated: g.list.some((x) => x.est), price, pct: Math.round(share * 100), level, recent });
  }
  return rows.sort((a, b) => (a.level === b.level ? b.spent - a.spent : a.level === "replace" ? -1 : 1));
}
