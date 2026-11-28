import { chargeRef } from "./ids";

/**
 * Every charge is paid on its own: a payment settles exactly one charge. This works out, for each charge, what has been
 * paid and what is still open. Payments from before this rule (not tied to a charge) are applied to the oldest
 * charges first, so balances stay the same as they always were.
 */
export type ChargeLike = { id: string; type: string; description: string; period: string | null; dueDate: Date; amount: number; chargeNo: number };
export type PayLike = { chargeId: string | null; amount: number };
export type ChargeState<C extends ChargeLike = ChargeLike> = C & { ref: string; paid: number; open: number };

export function chargeStates<C extends ChargeLike>(charges: C[], payments: PayLike[], asOf: Date): ChargeState<C>[] {
  const due = charges.filter((c) => c.dueDate <= asOf && c.amount > 0).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.chargeNo - b.chargeNo);
  const direct = new Map<string, number>();
  let legacy = 0;
  for (const p of payments) {
    if (p.amount <= 0) continue; // a refund is not a payment of a charge
    if (p.chargeId) direct.set(p.chargeId, (direct.get(p.chargeId) ?? 0) + p.amount);
    else legacy += p.amount;
  }
  // Money paid beyond a charge's own amount is not lost: it goes to the oldest charges still open (like a payment not tied to a charge).
  for (const c of due) legacy += Math.max(0, (direct.get(c.id) ?? 0) - c.amount);
  const out: ChargeState<C>[] = [];
  for (const c of due) {
    const d = Math.min(c.amount, direct.get(c.id) ?? 0);
    let paid = d;
    const room = c.amount - d;
    if (room > 0 && legacy > 0) {
      const used = Math.min(room, legacy);
      legacy -= used;
      paid += used;
    }
    out.push({ ...c, ref: chargeRef(c.type, c.chargeNo), paid, open: c.amount - paid });
  }
  return out;
}

/** Only the charges that still have something to pay, oldest first. */
export const openChargeStates = <C extends ChargeLike>(charges: C[], payments: PayLike[], asOf: Date) => chargeStates(charges, payments, asOf).filter((c) => c.open > 0);
