import { addDays, parseDateInput } from "./dates";

export type ExistingStayInput = { bedId: string; moveIn: string; rent: string; deposit: string };
export type ExistingStay = { bedId: string; moveInDate: Date; claimedRent: number; claimedDeposit: number };

const whole = (s: string): number | null => {
  const t = s.replace(/[,\s₹]/g, "");
  return /^\d{1,9}$/.test(t) ? Number(t) : null;
};

/**
 * What someone who already lives in the PG says about their stay: the bed, since when, and the rent and deposit they pay. These are claims: the owner
 * checks them against the PG's own register before adding the person. Here they only have to be sensible: a free bed of this PG, a date that is not
 * in the future, an amount of rent, and a deposit (blank counts as none).
 */
export function checkExistingStay(i: ExistingStayInput, freeBedIds: Set<string>, asOf: Date): { error: "errJoinBed" | "errMoveIn" | "errMonthlyRent" | "errDeposit" } | { value: ExistingStay } {
  if (!i.bedId || !freeBedIds.has(i.bedId)) return { error: "errJoinBed" };
  const moveIn = parseDateInput(i.moveIn);
  if (!moveIn || moveIn > addDays(asOf, 1) || moveIn < addDays(asOf, -365 * 30)) return { error: "errMoveIn" };
  const rent = whole(i.rent);
  if (rent === null || rent < 1 || rent > 1_000_000) return { error: "errMonthlyRent" };
  const deposit = i.deposit.trim() === "" ? 0 : whole(i.deposit);
  if (deposit === null || deposit > 10_000_000) return { error: "errDeposit" };
  return { value: { bedId: i.bedId, moveInDate: moveIn, claimedRent: rent, claimedDeposit: deposit } };
}
