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

// Referral: when a friend you brought makes their first payment to Neravu, you get free days: up to 30 (a month), never more than the friend
// actually paid for, and up to 300 in all (10 months; the limit is not shown to owners). So a referral can never give away more than it brings in.
export const REFERRAL_FULL_DAYS = 30;
export const REFERRAL_CAP_DAYS = 300;

/**
 * Free days for one paying friend. Worth at most what the friend paid: if the owner who referred runs a bigger bill (say 5 PGs) than
 * the friend's first payment, the reward shrinks in the same proportion, so making a second account and paying for it never earns a profit.
 */
export function referralDays(o: { friendPaid: number; referrerMonthly: number; alreadyDays: number }): number {
  const left = Math.max(0, REFERRAL_CAP_DAYS - o.alreadyDays);
  if (o.friendPaid <= 0) return 0;
  const share = o.referrerMonthly > 0 ? Math.floor((REFERRAL_FULL_DAYS * o.friendPaid) / o.referrerMonthly) : REFERRAL_FULL_DAYS;
  return Math.max(0, Math.min(REFERRAL_FULL_DAYS, share, left));
}

export type PayerId = { contact?: string | null; email?: string | null; vpa?: string | null };
const last10 = (v?: string | null) => (v ?? "").replace(/\D/g, "").slice(-10);

/** Are these the same person's money? Same mobile, email or UPI ID. Only what is set on both sides can match. */
export function samePayer(a: PayerId, b: PayerId): boolean {
  const c = last10(a.contact);
  const e = (a.email ?? "").trim().toLowerCase();
  const v = (a.vpa ?? "").trim().toLowerCase();
  return (c.length === 10 && c === last10(b.contact)) || (!!e && e === (b.email ?? "").trim().toLowerCase()) || (!!v && v === (b.vpa ?? "").trim().toLowerCase());
}

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** A short code with no look-alike letters (no 0/O, 1/I/L). */
export function newReferralCode(rand: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join("");
}
export const cleanReferralCode = (raw: unknown): string | null => {
  const s = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z0-9]{4,12}$/.test(s) ? s : null;
};

export type ReminderStage = "T-7" | "T-3" | "T-1" | "T0" | "T+3" | "T+6" | "LOCK";

// Days from the end of cover (negative = before it ends) at which each reminder goes. The last one is the day the PG turns view-only.
const LADDER: [number, ReminderStage][] = [[-7, "T-7"], [-3, "T-3"], [-1, "T-1"], [0, "T0"], [3, "T+3"], [6, "T+6"]];

/** The one reminder an owner is due right now: the latest step reached. null if cover ends in more than 7 days. Only this one is sent, so a missed day never causes a pile of messages. */
export function reminderStage(end: Date, now: Date): ReminderStage | null {
  const d = (now.getTime() - end.getTime()) / DAY;
  if (d > GRACE_DAYS) return "LOCK";
  let stage: ReminderStage | null = null;
  for (const [at, s] of LADDER) if (d >= at) stage = s;
  return stage;
}
