import { addDays, parseDateInput } from "./dates";

/** `rent` and `deposit` are what the person typed: used only for a figure the PG has not set. */
export type ExistingStayInput = { bedId: string; moveIn: string; rent?: number | null; deposit?: number | null };
export type ExistingStay = { bedId: string; moveInDate: Date; claimedRent: number; claimedDeposit: number | null };

/**
 * What someone who already lives in the PG says about their stay: the bed, since when, and the rent and deposit. The form shows both figures. When the
 * PG has set one in its register (the room's rent, the PG's deposit) it is filled in and locked, and whatever is sent is ignored; when the PG has not,
 * the person types it. The owner still checks the whole form against the register before adding the person. The bed has to be a free bed of this
 * PG and the date a sensible one that is not in the future. `register.rent` is the room's rent; `register.deposit` is what the PG holds (null when not set).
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
  const rent = register.rent && register.rent >= 1 ? register.rent : i.rent ?? null;
  if (!rent || rent < 1 || rent > 1_000_000) return { error: "errMonthlyRent" };
  const typed = i.deposit != null && i.deposit >= 0 && i.deposit <= 10_000_000 ? i.deposit : null;
  return { value: { bedId: i.bedId, moveInDate: moveIn, claimedRent: rent, claimedDeposit: register.deposit ?? typed } };
}
