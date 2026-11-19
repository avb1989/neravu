import { addDays } from "./dates";

/**
 * The dates the bank check starts with: from one day before the earliest payment that is waiting to be confirmed to one day
 * after the latest, so nothing at the edges is missed. null when nothing is waiting.
 */
export function bankCheckRange(paidOn: Date[]): { from: Date; to: Date } | null {
  if (paidOn.length === 0) return null;
  let lo = paidOn[0].getTime();
  let hi = lo;
  for (const d of paidOn) {
    const t = d.getTime();
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  return { from: addDays(new Date(lo), -1), to: addDays(new Date(hi), 1) };
}
