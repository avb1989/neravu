// What an owner pays Neravu. Pure rules, no database: a flat price per PG per month, 3 months free at the start (more if Neravu grants it),
// months can be paid in one go. A late owner is reminded for 7 days, after that the PG is view-only.

export const FREE_MONTHS = 3;
export const GRACE_DAYS = 7;
export const MONTH_CHOICES = [1, 3, 12] as const;
const DAY = 24 * 3600_000;

export function addMonths(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + n);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

type O = { createdAt: Date; freeUntil: Date | null; paidUntil: Date | null };

/** The day free use ends: what Neravu set, else 3 months after joining. */
export const freeEnd = (o: O): Date => o.freeUntil ?? addMonths(o.createdAt, FREE_MONTHS);

/** Everything up to this moment is covered (free or paid). */
export const coveredUntil = (o: O): Date => {
  const f = freeEnd(o);
  return o.paidUntil && o.paidUntil > f ? o.paidUntil : f;
};

export type BillingState = "OFF" | "FREE" | "PAID" | "DUE" | "LOCKED";

/** OFF: no price set yet, so nobody is charged. FREE / PAID: covered. DUE: reminders. LOCKED: more than 7 days late. */
export function billingState(o: O, now: Date, priceSet: boolean): BillingState {
  if (!priceSet) return "OFF";
  const end = coveredUntil(o);
  if (now < end) return o.paidUntil && o.paidUntil > freeEnd(o) ? "PAID" : "FREE";
  return now.getTime() - end.getTime() > GRACE_DAYS * DAY ? "LOCKED" : "DUE";
}

/** Whole days left (never below 0) until the covered time ends. */
export const daysLeft = (o: O, now: Date): number => Math.max(0, Math.ceil((coveredUntil(o).getTime() - now.getTime()) / DAY));

export const invoiceAmount = (pgCount: number, pricePerPg: number, months: number): number => Math.max(0, Math.round(pgCount)) * Math.max(0, Math.round(pricePerPg)) * Math.max(0, Math.round(months));

/** Paid months start where the cover ends (after the free months), or today if the owner was already late. */
export function extendedUntil(o: O, months: number, now: Date): Date {
  const end = coveredUntil(o);
  return addMonths(end > now ? end : now, months);
}

export const isMonthChoice = (n: number): n is (typeof MONTH_CHOICES)[number] => (MONTH_CHOICES as readonly number[]).includes(n);

/** The receipt number owners see: NR-0001. */
export const receiptRef = (n: number): string => `NR-${String(n).padStart(4, "0")}`;

/** The days a payment covers: from where cover ended (or today, if late) for the months paid. */
export function coverFor(o: O, months: number, now: Date): { from: Date; to: Date } {
  const end = coveredUntil(o);
  return { from: end > now ? end : now, to: extendedUntil(o, months, now) };
}
