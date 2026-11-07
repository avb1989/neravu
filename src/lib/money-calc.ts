import { diffDays } from "./dates";

// The small sums behind the Money tiles. Pure functions, so they can be tested without a database.

/** Costs counted as "food" for the cost per person per day. */
export const FOOD_CATEGORIES = ["Groceries", "Daily fresh", "Cooking gas"] as const;

/** A refund paid back in cash comes out of the cash drawer (the settlement page defaults to cash). */
export const isCashRefund = (p: { method: string; reference: string | null }) => p.method === "REFUND" && (p.reference === null || p.reference === "CASH");

/** Cash that should be in hand: what was counted last time, plus cash received, minus cash paid out. */
export const expectedCash = (opening: number, cashIn: number, cashOut: number) => opening + cashIn - cashOut;

/** How far a cash count is from what the book says it should be. Positive means more cash than the book. */
export const cashDifference = (counted: number, expected: number) => counted - expected;

/** Rent lost to empty beds: the rent of each vacant bed. */
export const vacancyCost = (vacantRents: number[]) => vacantRents.reduce((s, r) => s + r, 0);

/** Per-day figure for a monthly amount (a month counted as 30 days, rounded to the rupee). */
export const perDay = (monthly: number) => Math.round(monthly / 30);

/** Days a tenant held a bed inside [from, to). A moved-out tenant counts until the move-out date. */
export function bedDays(t: { moveIn: Date; moveOut: Date | null; status: string }, from: Date, to: Date): number {
  const end = t.status === "MOVED_OUT" ? (t.moveOut ?? t.moveIn) : t.moveOut && t.moveOut < to ? t.moveOut : to;
  const start = t.moveIn > from ? t.moveIn : from;
  const stop = end < to ? end : to;
  return Math.max(0, diffDays(stop, start));
}

/** Food cost for one person for one day (0 until there is a bed-day to divide by). */
export const costPerHead = (foodTotal: number, bedDayCount: number) => (bedDayCount > 0 ? Math.round(foodTotal / bedDayCount) : 0);

/** "3 days" style age for cash lying with someone: whole days from the payment date to today. */
export const ageDays = (paidOn: Date, asOf: Date) => Math.max(0, diffDays(asOf, paidOn));
