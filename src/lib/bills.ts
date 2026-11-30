import { addMonths } from "./billing-rules";
import { diffDays } from "./dates";

// Bills and renewals: what the PG pays again and again. Pure helpers (no database).

/** How often, in months. 0 is a bill that is paid once. */
export const BILL_EVERY = [1, 3, 6, 12, 0] as const;
export type BillEvery = (typeof BILL_EVERY)[number];
export const isBillEvery = (n: number): n is BillEvery => (BILL_EVERY as readonly number[]).includes(n);

export type BillTemplate = { id: string; category: string; every: BillEvery };

/**
 * Ready-made bills, so an owner picks one instead of typing: the usual how-often and the cost it is booked under come with it.
 * The name shown comes from the language file (`billTpl_<id>`).
 */
export const BILL_TEMPLATES: BillTemplate[] = [
  { id: "electricity", category: "Electricity", every: 1 },
  { id: "water", category: "Water", every: 1 },
  { id: "internet", category: "Internet & TV", every: 1 },
  { id: "rent", category: "Rent / lease", every: 1 },
  { id: "gas", category: "Cooking gas", every: 1 },
  { id: "salary", category: "Staff salary", every: 1 },
  { id: "lift", category: "Repairs & maintenance", every: 3 },
  { id: "pest", category: "Cleaning & housekeeping", every: 3 },
  { id: "ro", category: "Repairs & maintenance", every: 6 },
  { id: "tank", category: "Cleaning & housekeeping", every: 6 },
  { id: "tax", category: "Other", every: 12 },
  { id: "insurance", category: "Other", every: 12 },
  { id: "fire", category: "Other", every: 12 },
  { id: "trade", category: "Other", every: 12 },
  { id: "other", category: "Other", every: 1 },
];

export type DueState = "OVERDUE" | "TODAY" | "SOON" | "LATER";

/** Where a due date stands today: late, due today, in the next 30 days, or further off. */
export function dueState(nextDue: Date, asOf: Date): { days: number; state: DueState } {
  const days = diffDays(nextDue, asOf); // negative = late
  return { days, state: days < 0 ? "OVERDUE" : days === 0 ? "TODAY" : days <= 30 ? "SOON" : "LATER" };
}

/** What a bill costs per month on average: a yearly 12,000 is 1,000 a month. One-time bills are not spread. */
export const monthlyEquivalent = (amount: number, every: number): number => (every > 0 ? Math.round(amount / every) : 0);

/**
 * Paying a bill: the months that payment covers (a yearly bill due on 1 Apr covers 1 Apr to 31 Mar), and when it falls due next.
 * A one-time bill has no next due date (it is finished).
 */
export function afterPayment(nextDue: Date, every: number): { coverFrom: Date; coverTo: Date; next: Date | null } {
  if (every <= 0) return { coverFrom: nextDue, coverTo: nextDue, next: null };
  const next = addMonths(nextDue, every);
  return { coverFrom: nextDue, coverTo: next, next };
}

/** Whole months a payment covers: 7 Dec 2026 to 7 Dec 2027 is 12. */
export function coverMonths(from: Date, to: Date): number {
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
}

const monthIndex = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();

/**
 * Does a payment that covers `months` months from `from` count in the month starting `monthStart`? Whole calendar months, starting with the one
 * `from` falls in (a yearly bill paid for 7 Dec to 7 Dec counts in the twelve months December to November, never a thirteenth).
 */
export const coversMonth = (from: Date, months: number, monthStart: Date): boolean => months > 0 && monthIndex(monthStart) >= monthIndex(from) && monthIndex(monthStart) < monthIndex(from) + months;

/** One month's share of a payment that covers several months (rounded, so only for showing; the months themselves add up exactly: see shareAt). */
export const shareOf = (amount: number, months: number): number => (months > 1 ? Math.round(amount / months) : amount);

/**
 * What month number `k` (0 = the first) of a payment that covers `months` months counts. The shares always add up to the payment: any rupees left
 * over from the division go one each to the first months (10,000 over 3 months is 3,334 + 3,333 + 3,333, never 9,999).
 */
export function shareAt(amount: number, months: number, k: number): number {
  if (months <= 1) return k === 0 ? amount : 0;
  if (k < 0 || k >= months) return 0;
  const base = Math.floor(amount / months);
  return base + (k < amount - base * months ? 1 : 0);
}

const firstOfMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

const DAY = 86_400_000;
const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * What a bill for a period costs in each calendar month it touches, day by day: every day of the period carries the same part of the amount, and a month
 * gets the days that fall in it. 5 April to 5 May (both dates counted, 31 days) is 26 days in April and 5 in May, so 3,100 is 2,600 in April and 500 in May.
 * `to` is the day AFTER the last day of the period. The parts always add up to the amount, to the rupee (the leftover goes to the first months).
 */
export function daySplit(amount: number, from: Date, to: Date): { month: Date; share: number; days: number }[] {
  const start = utcDay(from);
  const end = utcDay(to);
  const total = Math.round((end - start) / DAY);
  if (total <= 0) return [{ month: firstOfMonth(from), share: amount, days: 0 }];
  // Days in each month the period touches, in order.
  const parts: { month: Date; days: number }[] = [];
  for (let t = start; t < end; ) {
    const d = new Date(t);
    const monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    const nextMonth = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const upTo = Math.min(end, nextMonth);
    parts.push({ month: new Date(monthStart), days: Math.round((upTo - t) / DAY) });
    t = upTo;
  }
  // Rounded running totals, so the parts add up exactly.
  let cum = 0;
  let given = 0;
  return parts.map((p) => {
    cum += p.days;
    const upTo = Math.round((amount * cum) / total);
    const share = upTo - given;
    given = upTo;
    return { month: p.month, share, days: p.days };
  });
}

/**
 * Which months a payment counts in, and how much in each. A payment that covers several months (a yearly bill paid through Bills) is spread over
 * the calendar months it covers, starting with the month its cover starts in. Anything else counts in full in the month it was paid.
 */
export function monthShares(e: { amount: number; spentOn: Date; coverFrom: Date | null; coverTo: Date | null }): { month: Date; share: number }[] {
  if (!e.coverFrom || !e.coverTo) return [{ month: firstOfMonth(e.spentOn), share: e.amount }];
  const months = coverMonths(e.coverFrom, e.coverTo);
  if (months <= 1) return [{ month: firstOfMonth(months === 1 ? e.coverFrom : e.spentOn), share: e.amount }];
  const start = firstOfMonth(e.coverFrom);
  return Array.from({ length: months }, (_, k) => ({ month: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k, 1)), share: shareAt(e.amount, months, k) }));
}

/**
 * A bill received for a printed billing period (an invoice) counts day by day over exactly the days it is for, whether it is paid yet or not. Anything
 * else with a cover keeps the month rule of monthShares. `periodEnd` is the last day of the period, both ends counted.
 */
export function invoiceShares(amount: number, periodStart: Date, periodEnd: Date): { month: Date; share: number }[] {
  return daySplit(amount, periodStart, new Date(utcDay(periodEnd) + DAY)).map(({ month, share }) => ({ month, share }));
}

export type BillStage = "SOON" | "T1" | "T0" | "L1" | "L3" | "L7" | "L14" | "L30";

/**
 * The one reminder a bill is due right now, from how many days are left (negative = late) and how many days before it the owner wants to be told.
 * Before the due date: once when it comes within the reminder days, once the day before, once on the day. After it: once at 1, 3, 7, 14 and 30
 * days late. Only the latest step reached is returned, so a day the job did not run never makes a pile of messages. null = nothing to say.
 */
export function billStage(days: number, remindDays: number): BillStage | null {
  if (days > remindDays) return null;
  if (days > 1) return "SOON";
  if (days === 1) return "T1";
  if (days === 0) return "T0";
  const late = -days;
  return late >= 30 ? "L30" : late >= 14 ? "L14" : late >= 7 ? "L7" : late >= 3 ? "L3" : "L1";
}
