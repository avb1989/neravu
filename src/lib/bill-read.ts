import { BILL_EVERY, type BillEvery } from "./bills";
import { EXPENSE_CATEGORIES } from "./format";
import { vendorKey } from "./image-hash";

/**
 * What a bill, invoice or renewal notice says, after it has been read from a photo or a PDF and checked. The picture is read by Claude (bill-ai.ts);
 * everything here is plain checking, so a wrong or made-up value can never reach a form: a date must be a real date near today, an amount must be a
 * sensible whole rupee figure, how often must be one of the choices a bill has, and anything doubtful is listed in `check` so the form can ask the person to look.
 */
export const BILL_KINDS = ["utility_bill", "invoice", "renewal_notice", "subscription_plan", "insurance", "tax_or_licence", "rent_or_lease", "statement_or_reminder", "paid_receipt", "estimate_or_quote", "other"] as const;
export type BillKind = (typeof BILL_KINDS)[number];

export type BillCheck = "amount" | "due" | "every" | "category";

export type BillRead = {
  isBill: boolean;
  kind: BillKind;
  /** Who is asking for the money, as printed. */
  biller: string | null;
  /** A short name for the bill list: "Airtel broadband", "BESCOM electricity". */
  title: string;
  category: string;
  /**
   * Rupees for this bill (whole rupees): what is to be paid now, or, when nothing is due because an earlier credit covers it, this period's own charges.
   * null when it could not be read with confidence.
   */
  amount: number | null;
  /** Rupees of credit the bill ends with (a negative net payable): nothing is due now. null when there is none. */
  credit: number | null;
  /** The document says it has already been paid. */
  paid: boolean;
  paidOn: string | null;
  /** YYYY-MM-DD */
  dueDate: string | null;
  billDate: string | null;
  /** The period the bill is for, when it says one (a 6 month plan: 1 Jan to 30 Jun). */
  periodStart: string | null;
  periodEnd: string | null;
  /** How often the PG will be billed: 1, 3, 6, 12, or 0 for once. null = not known. */
  every: BillEvery | null;
  /** Account, consumer, policy or invoice number. */
  reference: string | null;
  /** Things the reader wants the person to know, in plain English. */
  notes: string[];
  /** The fields the person should look at before saving. */
  check: BillCheck[];
};

export const NOT_A_BILL: BillRead = { isBill: false, kind: "other", biller: null, title: "", category: "Other", amount: null, credit: null, paid: false, paidOn: null, dueDate: null, billDate: null, periodStart: null, periodEnd: null, every: null, reference: null, notes: [], check: [] };

const MAX_AMOUNT = 10_000_000;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim().slice(0, max);
  return s ? s : null;
};
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[,₹\s]|rs\.?/gi, "")) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** A real calendar date written YYYY-MM-DD, within three years either side of today; otherwise null. */
export function cleanDate(v: unknown, asOf: Date): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const [y, m, d] = v.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  const day = 86_400_000;
  const now = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());
  if (t < now - 3 * 366 * day || t > now + 3 * 366 * day) return null;
  return v;
}

/** The nearest way a bill can repeat (1, 3, 6, 12 months); a tie goes to the shorter. */
export function nearestEvery(months: number): BillEvery {
  let best: BillEvery = 1;
  let bestD = Infinity;
  for (const n of BILL_EVERY) {
    if (n === 0) continue;
    const d = Math.abs(n - months);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

/** Whole months between the first and last day of a period: 1 Jan to 30 Jun is 6, 1 Apr to 31 Mar is 12. */
export function periodMonths(start: string, end: string): number | null {
  const s = Date.parse(`${start}T00:00:00Z`);
  const e = Date.parse(`${end}T00:00:00Z`);
  if (!(e >= s)) return null;
  const days = (e - s) / 86_400_000 + 1;
  const m = Math.round(days / 30.44);
  return m >= 1 && m <= 60 ? m : null;
}

/**
 * When the reader did not name the amount to pay, choose it from the money figures it saw on the bill, by what each is called: the payable or due
 * figure first, then a total. Taxes, discounts, arrears, late fees and round-offs are never picked on their own. Returns null when nothing fits.
 */
export function pickAmount(seen: unknown): { amount: number; label: string } | null {
  if (!Array.isArray(seen)) return null;
  const ranks: RegExp[] = [/(net\s*)?(amount\s*)?payable|amount\s*due|total\s*due|pay\s*now|pay\s*by|net\s*amount|balance\s*due/i, /grand\s*total|invoice\s*(total|amount)|bill\s*amount|total\s*amount|total\s*bill|total\s*premium|premium/i, /\btotal\b|\bamount\b|\bcharges?\b/i];
  const never = /tax|gst|cgst|sgst|igst|cess|discount|previous|arrear|late|fine|penalty|subsidy|round|advance|deposit|paid|credit|rebate|rate|unit|quantity/i;
  let best: { rank: number; amount: number; label: string } | null = null;
  for (const e of seen) {
    if (!isObj(e)) continue;
    const label = text(e.label, 60);
    const a = num(e.amount);
    if (!label || a === null || a < 1 || a > MAX_AMOUNT) continue;
    const rank = ranks.findIndex((r) => r.test(label));
    if (rank < 0) continue;
    if (never.test(label) && rank > 0 && !ranks[0].test(label)) continue;
    const amount = Math.round(a);
    if (!best || rank < best.rank || (rank === best.rank && amount > best.amount)) best = { rank, amount, label };
  }
  return best ? { amount: best.amount, label: best.label } : null;
}

/** Validate what the reader returned. Never throws. */
export function parseBillRead(raw: unknown, asOf: Date): BillRead {
  if (!isObj(raw) || raw.is_bill !== true) return { ...NOT_A_BILL };
  const check = new Set<BillCheck>();
  const notes: string[] = [];
  const kind = (BILL_KINDS as readonly string[]).includes(String(raw.kind)) ? (raw.kind as BillKind) : "other";
  const biller = text(raw.biller, 80);
  let title = text(raw.title, 80) ?? biller ?? "";
  if (!title) title = "";

  // Amount: whole rupees. A line-by-line list, when the reader gave one, has to add up to it; if not the person is asked to look.
  let amount: number | null = null;
  let credit: number | null = null;
  const a = num(raw.amount_payable);
  const cur = num(raw.current_charges);
  if (a !== null && a >= 1 && a <= MAX_AMOUNT) amount = Math.round(a);
  else if (a !== null && a < 0 && a >= -MAX_AMOUNT) {
    // A negative net payable is a credit (arrears paid in advance): nothing is due now. The bill is kept for what this period cost.
    credit = Math.round(-a);
    notes.push(`Nothing is due now: this bill ends with a credit of ₹${credit.toLocaleString("en-IN")}.`);
    if (cur !== null && cur >= 1 && cur <= MAX_AMOUNT) {
      amount = Math.round(cur);
      notes.push(`The amount is this period's charges, ₹${amount.toLocaleString("en-IN")}, which the credit covers.`);
    }
    check.add("amount");
  } else if (a !== null && a === 0 && cur !== null && cur >= 1 && cur <= MAX_AMOUNT) {
    amount = Math.round(cur);
    notes.push(`Nothing is due now. The amount is this period's charges, ₹${amount.toLocaleString("en-IN")}.`);
    check.add("amount");
  }
  if (amount === null) {
    // The reader gave no amount to pay: take it from the figures it saw, and ask the person to look.
    const p = pickAmount(raw.amounts_seen);
    if (p) {
      amount = p.amount;
      notes.push(`Amount taken from “${p.label}”. Please check it.`);
    }
    check.add("amount");
  }
  if (Array.isArray(raw.charges) && amount !== null) {
    const lines = raw.charges.map((c) => (isObj(c) ? num(c.amount) : null)).filter((n): n is number => n !== null);
    if (lines.length >= 2) {
      const sum = Math.round(lines.reduce((s, n) => s + n, 0));
      if (Math.abs(sum - amount) > Math.max(5, amount * 0.02)) {
        check.add("amount");
        notes.push(`The lines on the bill add up to ₹${sum.toLocaleString("en-IN")}, not ₹${amount.toLocaleString("en-IN")}.`);
      }
    }
  }
  if (raw.amount_unsure === true) check.add("amount");

  const dueDate = cleanDate(raw.due_date, asOf);
  const billDate = cleanDate(raw.bill_date, asOf);
  const periodStart = cleanDate(raw.period_start, asOf);
  let periodEnd = cleanDate(raw.period_end, asOf);
  if (periodStart && periodEnd && periodEnd < periodStart) periodEnd = null;
  const paid = raw.already_paid === true;
  const paidOn = paid ? cleanDate(raw.paid_on, asOf) : null;

  // How often: what the bill says, else the length of the period it covers.
  let every: BillEvery | null = null;
  const rec = num(raw.recurrence_months);
  if (rec === 0 || raw.one_time === true) every = 0;
  else if (rec !== null && rec >= 1 && rec <= 60) every = nearestEvery(Math.round(rec));
  if (every !== null && rec !== null && rec > 0 && every !== rec) notes.push(`Billed every ${Math.round(rec)} months; a bill here repeats every ${every}.`);
  if (every === null && periodStart && periodEnd) {
    const m = periodMonths(periodStart, periodEnd);
    if (m !== null) every = nearestEvery(m);
  }
  if (every === null) check.add("every");

  if (!dueDate && !paid) check.add("due");
  // An old bill: the person may be adding something that was settled long ago.
  if (dueDate && !paid) {
    const days = Math.round((Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()) - Date.parse(`${dueDate}T00:00:00Z`)) / 86_400_000);
    if (days > 90) notes.push(`This bill fell due ${days} days ago (${dueDate}). If it is already settled, set the next due date to the next one.`);
  }
  const category = (EXPENSE_CATEGORIES as readonly string[]).includes(String(raw.category)) ? String(raw.category) : "Other";
  if (category === "Other" && kind === "utility_bill") check.add("category");

  const extra = Array.isArray(raw.notes) ? raw.notes.map((n) => text(n, 160)).filter((n): n is string => !!n).slice(0, 4) : [];
  return {
    isBill: true,
    kind,
    biller,
    title,
    category,
    amount,
    credit,
    paid,
    paidOn,
    dueDate,
    billDate,
    periodStart,
    periodEnd,
    every,
    reference: text(raw.reference, 60),
    notes: [...notes, ...extra].slice(0, 5),
    check: [...check],
  };
}

/** The date a new bill should first fall due: the due date it states, else the start of the period when that is still ahead, else a fortnight after the bill date. */
export function firstDue(r: BillRead, asOf: Date): { date: string; guessed: boolean } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const today = iso(asOf);
  if (r.dueDate) return { date: r.dueDate, guessed: false };
  if (r.paid && r.paidOn) return { date: r.paidOn, guessed: true };
  if (r.periodStart && r.periodStart >= today) return { date: r.periodStart, guessed: true };
  if (r.billDate) {
    const d = new Date(`${r.billDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 15);
    return { date: iso(d), guessed: true };
  }
  return { date: today, guessed: true };
}

export type BillLike = { id: string; name: string; category: string; everyMonths: number };

/** The bill already on the list that this document is most likely for (same biller or name); null when none clearly is. */
export function matchBill<B extends BillLike>(r: BillRead, bills: B[]): B | null {
  const keys = [vendorKey(r.biller), vendorKey(r.title)].filter((k) => k.length >= 3);
  if (!keys.length) return null;
  let best: { b: B; score: number } | null = null;
  for (const b of bills) {
    const nk = vendorKey(b.name);
    if (nk.length < 3) continue;
    const named = keys.some((k) => k.includes(nk) || nk.includes(k));
    if (!named) continue;
    const score = 2 + (b.category === r.category ? 1 : 0) + (r.every !== null && b.everyMonths === r.every ? 1 : 0);
    if (!best || score > best.score) best = { b, score };
  }
  return best?.b ?? null;
}
