import { addDays, parseDateInput } from "./dates";

/** `rent`, `advance` and `refundable` are what the person typed: used only for a figure the PG has not set. */
export type ExistingStayInput = { bedId: string; moveIn: string; rent?: number | null; advance?: number | null; refundable?: number | null };
export type ExistingStay = { bedId: string; moveInDate: Date; claimedRent: number; claimedDeposit: number | null };
export type StayRegister = { rent: number | null; advance: number | null; refundable: number | null };

/**
 * What someone who already lives in the PG says about their stay: the bed, since when, the rent, the deposit and the refund expected. The form shows all
 * three figures. When the PG has set one in its register (the room's own figures, or the PG's when the room has none) it is filled in and locked, and whatever
 * is sent is ignored; when the PG has not, the person types it. The owner still checks the whole form against the register before adding the person.
 * The bed has to be a free bed of this PG and the date a sensible one that is not in the future. The amount Neravu holds and gives back is the refund
 * expected; when only a deposit is known, that.
 */
export function checkExistingStay(
  i: ExistingStayInput,
  freeBedIds: Set<string>,
  asOf: Date,
  register: StayRegister,
): { error: "errJoinBed" | "errMoveIn" | "errMonthlyRent" | "errRefundMore" } | { value: ExistingStay } {
  if (!i.bedId || !freeBedIds.has(i.bedId)) return { error: "errJoinBed" };
  const moveIn = parseDateInput(i.moveIn);
  if (!moveIn || moveIn > addDays(asOf, 1) || moveIn < addDays(asOf, -365 * 30)) return { error: "errMoveIn" };
  const rent = register.rent && register.rent >= 1 ? register.rent : i.rent ?? null;
  if (!rent || rent < 1 || rent > 1_000_000) return { error: "errMonthlyRent" };
  const sane = (n: number | null | undefined) => (n != null && n >= 0 && n <= 10_000_000 ? n : null);
  const advance = register.advance ?? sane(i.advance);
  const refundable = register.refundable ?? sane(i.refundable);
  if (advance !== null && refundable !== null && refundable > advance) return { error: "errRefundMore" };
  return { value: { bedId: i.bedId, moveInDate: moveIn, claimedRent: rent, claimedDeposit: refundable ?? advance } };
}
