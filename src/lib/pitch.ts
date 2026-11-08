/**
 * The savings calculator shown to a prospective PG owner. Five questions every owner can answer in a minute,
 * a few optional ones for a closer estimate, and everything else worked out by Neravu from stated assumptions.
 *
 * Rules that keep it honest:
 *  - Every line is "what you told us x a stated share". The shares are written next to the number, on screen and in
 *    the PDF, and are estimates of what Neravu can do, never a guarantee.
 *  - Money and hours are shown separately. Hours become rupees only if the owner gives the value of an hour.
 *  - Nothing is counted twice: pending rent is one number (it already includes tenants who left owing), vacancy
 *    savings can never exceed what the empty beds actually cost, and a question left blank leaves its line out.
 */

export type PitchInputs = {
  // The five everyone answers
  beds: number;
  occupied: number; // beds with a tenant today
  rent: number; // average rent per bed per month, rupees
  pendingRent: number; // rupees of rent usually still pending at month-end
  elecLost: number; // rupees of electricity a month not recovered from tenants
  // Optional, for a closer estimate (0 = not answered, the line is left out)
  leavers: number; // tenants leaving per month
  emptyDays: number; // days a bed usually stays empty between tenants
  cashPct: number; // percent of rent received in cash
  chased: number; // tenants you have to remind each month
  hourValue: number; // rupees an hour of your (or staff) time costs: only then are hours shown in rupees
};

export const PITCH_BASIC = ["beds", "occupied", "rent", "pendingRent", "elecLost"] as const;
export const PITCH_OPTIONAL = ["leavers", "emptyDays", "cashPct", "chased", "hourValue"] as const;

export const PITCH_DEFAULTS: PitchInputs = {
  beds: 40,
  occupied: 34,
  rent: 8000,
  pendingRent: 8000,
  elecLost: 3000,
  leavers: 0,
  emptyDays: 0,
  cashPct: 0,
  chased: 0,
  hourValue: 0,
};

/** Upper limits so a typo cannot produce silly totals. (occupied, pending rent and the like are also kept below what is possible.) */
export const PITCH_MAX: PitchInputs = {
  beds: 2000,
  occupied: 2000,
  rent: 100000,
  pendingRent: 100000000,
  elecLost: 1000000,
  leavers: 500,
  emptyDays: 90,
  cashPct: 100,
  chased: 2000,
  hourValue: 10000,
};

/** The estimates of what Neravu does, written next to every number. Not guarantees. */
export const PITCH_SHARES = {
  pendingRecovered: 0.5, // some dues are never paid whatever you do; this is the part reminders and the Today list bring back
  elecRecovered: 0.8, // every room's bill reaches every tenant's dues
  cashLostShare: 0.01, // we assume 1% of cash rent goes missing where cash is handled by several people
  cashStopped: 0.8, // caretakers record cash in their name; the owner confirms handover
  vacancyShorter: 0.25, // QR at the gate, empty beds shared on WhatsApp
  remindMins: 5, // minutes to remind one tenant by hand
  remindSaved: 0.7, // reminders in one tap
  receiptMins: 3, // minutes to write one receipt by hand
  billsPerTwoTenants: 1, // we assume one bill or expense to write down for every two tenants a month
  billMins: 5,
  billsSaved: 0.7, // photo of the bill instead of writing it down
  tenantsPerRoom: 3, // we assume 3-sharing rooms when working out electricity splitting
  roomMins: 10, // minutes per room per month to work out shares by hand
  roomSaved: 0.8,
  joinMins: 20, // minutes of paperwork per new tenant
  joinSaved: 0.75,
} as const;

export type PitchMoneyKey = "rent" | "elec" | "cash" | "vacancy";
export type PitchHourKey = "remind" | "receipts" | "bills" | "split" | "join";
/** `base` is the number the owner gave (or we derived) and `pct` the share applied, both shown in the "how" line. */
export type PitchLine = { key: PitchMoneyKey | PitchHourKey; hours: number; rupees: number; base: number; pct: number };
export type PitchResult = {
  rentRoll: number;
  vacantBeds: number;
  moneyLines: PitchLine[];
  hourLines: PitchLine[];
  money: number; // rupees recovered or saved a month
  hours: number; // hours saved a month
  timeValue: number | null; // hours in rupees, only when the owner gave the value of an hour
  perYear: number; // money x 12 (hours are not added in unless valued)
};

const num = (v: unknown, max: number): number => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};

type Raw = Partial<Record<keyof PitchInputs | "occupancy" | "unpaidPct", unknown>>;

/**
 * Clean whatever came from a form (strings, blanks, negatives, huge numbers) into usable inputs. A blank basic answer
 * uses the example value; a blank optional answer means "not answered". Pitches saved with the old, longer form are
 * converted so their PDFs still open.
 */
export function cleanPitchInputs(raw: Raw): PitchInputs {
  const legacy = raw.occupancy !== undefined && raw.occupied === undefined;
  const r = { ...raw } as Record<string, unknown>;
  if (legacy) {
    const beds = num(raw.beds, PITCH_MAX.beds) || PITCH_DEFAULTS.beds;
    const occ = Math.round((beds * num(raw.occupancy, 100)) / 100);
    r.occupied = occ;
    r.pendingRent = Math.round((occ * num(raw.rent, PITCH_MAX.rent) * num(raw.unpaidPct, 50)) / 100);
    r.chased = 0;
  }
  const out = {} as PitchInputs;
  for (const k of Object.keys(PITCH_DEFAULTS) as (keyof PitchInputs)[]) {
    const basic = (PITCH_BASIC as readonly string[]).includes(k);
    out[k] = r[k] === undefined || r[k] === "" ? (basic ? PITCH_DEFAULTS[k] : 0) : num(r[k], PITCH_MAX[k]);
  }
  // Keep the answers possible: no more occupied than beds, no more pending than a month's rent, and so on.
  out.occupied = Math.min(out.occupied, out.beds);
  out.pendingRent = Math.min(out.pendingRent, out.occupied * out.rent);
  out.leavers = Math.min(out.leavers, out.occupied);
  out.chased = Math.min(out.chased, out.occupied);
  return out;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const pct = (x: number) => Math.round(x * 100);

export function computePitch(i: PitchInputs): PitchResult {
  const s = PITCH_SHARES;
  const rentRoll = i.occupied * i.rent;
  const vacantBeds = Math.max(0, i.beds - i.occupied);
  const pending = Math.min(i.pendingRent, rentRoll); // pending rent cannot be more than a month's rent
  // Vacancy: only the empty days between tenants, and never more than the empty beds really cost.
  const vacancyLoss = i.leavers * i.emptyDays * (i.rent / 30);
  const vacancyCap = vacantBeds * i.rent;
  const moneyLines: PitchLine[] = [
    { key: "rent", hours: 0, rupees: Math.round(pending * s.pendingRecovered), base: pending, pct: pct(s.pendingRecovered) },
    { key: "elec", hours: 0, rupees: Math.round(i.elecLost * s.elecRecovered), base: i.elecLost, pct: pct(s.elecRecovered) },
    { key: "cash", hours: 0, rupees: Math.round((rentRoll * i.cashPct * s.cashLostShare * s.cashStopped) / 100), base: Math.round((rentRoll * i.cashPct) / 100), pct: pct(s.cashLostShare * s.cashStopped) },
    { key: "vacancy", hours: 0, rupees: Math.round(Math.min(vacancyLoss * s.vacancyShorter, vacancyCap)), base: Math.round(Math.min(vacancyLoss, vacancyCap)), pct: pct(s.vacancyShorter) },
  ];
  const tenantsBills = Math.round((i.occupied * s.billsPerTwoTenants) / 2);
  const rooms = Math.ceil(i.occupied / s.tenantsPerRoom);
  const hourLines: PitchLine[] = [
    { key: "remind", hours: r1((i.chased * s.remindMins * s.remindSaved) / 60), rupees: 0, base: i.chased, pct: pct(s.remindSaved) },
    { key: "receipts", hours: r1((i.occupied * s.receiptMins) / 60), rupees: 0, base: i.occupied, pct: 100 },
    { key: "bills", hours: r1((tenantsBills * s.billMins * s.billsSaved) / 60), rupees: 0, base: tenantsBills, pct: pct(s.billsSaved) },
    // Only for an owner who splits electricity between tenants (the one who loses some of it).
    { key: "split", hours: i.elecLost > 0 ? r1((rooms * s.roomMins * s.roomSaved) / 60) : 0, rupees: 0, base: rooms, pct: pct(s.roomSaved) },
    { key: "join", hours: r1((i.leavers * s.joinMins * s.joinSaved) / 60), rupees: 0, base: i.leavers, pct: pct(s.joinSaved) },
  ];
  const money = moneyLines.reduce((a, l) => a + l.rupees, 0);
  const hours = r1(hourLines.reduce((a, l) => a + l.hours, 0));
  return { rentRoll, vacantBeds, moneyLines, hourLines, money, hours, timeValue: i.hourValue > 0 ? Math.round(hours * i.hourValue) : null, perYear: money * 12 };
}

/** Problems PG owners commonly name; ticked in the calculator and kept with the pitch. */
export const PAINS = [
  "chase",
  "alreadyPaid",
  "cash",
  "receipts",
  "electricity",
  "bills",
  "vacancy",
  "police",
  "deposit",
  "repairs",
  "staff",
  "records",
  "food",
] as const;
export type Pain = (typeof PAINS)[number];

export const INTEREST = ["HOT", "MAYBE", "NO"] as const;

/** A problem the owner named that is not in the list is stored as "custom:<their words>". */
export const CUSTOM_PAIN = "custom:";
export const isCustomPain = (p: string) => p.startsWith(CUSTOM_PAIN);
export const customPainText = (p: string) => p.slice(CUSTOM_PAIN.length);

/** Keep the ticked problems that are real: known keys, and short custom ones (deduplicated, at most 10). */
export function cleanPains(values: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of values) {
    let p = v;
    if (isCustomPain(v)) {
      const text = customPainText(v).replace(/\s+/g, " ").trim().slice(0, 80);
      if (!text) continue;
      p = CUSTOM_PAIN + text;
    } else if (!(PAINS as readonly string[]).includes(v)) continue;
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    if (isCustomPain(p) && out.filter(isCustomPain).length >= 10) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}
