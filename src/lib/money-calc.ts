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

/**
 * Which charges are still unpaid. Payments are applied to the oldest charges first (the same rule as the
 * ledger), so the unpaid amounts always add up to what the tenant owes.
 */
export function unpaidByCharge<T extends { amount: number; dueDate: Date }>(charges: T[], paid: number): { charge: T; unpaid: number }[] {
  let pool = paid;
  const out: { charge: T; unpaid: number }[] = [];
  for (const c of [...charges].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())) {
    const used = Math.min(Math.max(pool, 0), c.amount);
    pool -= used;
    if (c.amount - used > 0) out.push({ charge: c, unpaid: c.amount - used });
  }
  return out;
}

/** Split an amount over weights so the parts add up exactly (the remainder goes to the first part). */
export function splitByWeight(amount: number, weights: number[]): number[] {
  const total = weights.reduce((s, w) => s + w, 0);
  if (!total) return weights.map(() => 0);
  const parts = weights.map((w) => Math.floor((amount * w) / total));
  const first = weights.findIndex((w) => w > 0);
  parts[first] += amount - parts.reduce((s, p) => s + p, 0);
  return parts;
}

/**
 * How much of each payment went to the security deposit. Payments are applied to the oldest charges first
 * (a deposit is due on the move-in day, so it comes first), the same rule as the ledger. A deposit is the
 * tenant's money to be returned, so it is never counted as earnings.
 */
export function depositPortions(
  charges: { type: string; amount: number; dueDate: Date }[],
  payments: { id: number; amount: number; paidOn: Date }[],
): Map<number, number> {
  const order = [...charges].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || (a.type === "DEPOSIT" ? -1 : 0) - (b.type === "DEPOSIT" ? -1 : 0));
  const left = order.map((c) => c.amount);
  const out = new Map<number, number>();
  for (const p of [...payments].filter((x) => x.amount > 0).sort((a, b) => a.paidOn.getTime() - b.paidOn.getTime() || a.id - b.id)) {
    let pool = p.amount;
    let dep = 0;
    for (let i = 0; i < order.length && pool > 0; i++) {
      const use = Math.min(pool, left[i]);
      left[i] -= use;
      pool -= use;
      if (order[i].type === "DEPOSIT") dep += use;
    }
    out.set(p.id, dep);
  }
  return out;
}
