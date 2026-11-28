import { addDays, parseDateInput } from "./dates";

export type ExistingStayInput = { bedId: string; moveIn: string };
export type ExistingStay = { bedId: string; moveInDate: Date; claimedRent: number; claimedDeposit: number | null };

/**
 * What someone who already lives in the PG says about their stay: the bed, and since when. The rent and the deposit are not asked: they come from
 * the PG's own register (the room's rent, and the PG's advance), so the person cannot change them. The owner still checks the whole form against
 * the register before adding the person. Here the bed has to be a free bed of this PG and the date a sensible one that is not in the future.
 * `rent` is the room's rent; `deposit` is what the PG holds back (null when the PG has not set one).
 */
export function checkExistingStay(
  i: ExistingStayInput,
  freeBedIds: Set<string>,
  asOf: Date,
  register: { rent: number | null; deposit: number | null },
): { error: "errJoinBed" | "errMoveIn" | "errMonthlyRent" } | { value: ExistingStay } {
  if (!i.bedId || !freeBedIds.has(i.bedId)) return { error: "errJoinBed" };
  const moveIn = parseDateInput(i.moveIn);
  if (!moveIn || moveIn > addDays(asOf, 1) || moveIn < addDays(asOf, -365 * 30)) return { error: "errMoveIn" };
  // A room with no rent set cannot be claimed: the register has to say what is paid.
  if (!register.rent || register.rent < 1) return { error: "errMonthlyRent" };
  return { value: { bedId: i.bedId, moveInDate: moveIn, claimedRent: register.rent, claimedDeposit: register.deposit } };
}
