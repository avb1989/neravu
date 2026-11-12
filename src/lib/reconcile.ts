import "server-only";
import { db } from "./db";
import { sendPaymentReceipt } from "./payment-receipt";

/**
 * A payment is reconciled when the money is confirmed: the bank statement matched it, the caretaker's cash was handed
 * over, the payment gateway or a bank alert confirmed it, or the owner checked it themselves. No receipt goes to the tenant
 * before that. This is the one place that says when and how it happened.
 */
export type ReconciledBy = "owner" | "cash handover" | "bank check" | "bank alert" | "gateway" | "owner confirmed";

/** Fields to put on a new payment that is confirmed from the start (owner's own cash, gateway, bank alert, owner's OK). */
export const reconciledNow = (by: ReconciledBy) => ({ reconciledAt: new Date(), reconciledBy: by });

/** Mark payments reconciled (those not yet) and send each one's receipt. Returns how many were newly reconciled. */
export async function reconcilePayments(ids: number[], by: ReconciledBy, opts: { sendReceipts?: boolean } = {}): Promise<number> {
  if (ids.length === 0) return 0;
  const fresh = await db.payment.findMany({ where: { id: { in: ids }, reconciledAt: null, amount: { gt: 0 } }, select: { id: true } });
  if (fresh.length === 0) return 0;
  await db.payment.updateMany({ where: { id: { in: fresh.map((p) => p.id) } }, data: reconciledNow(by) });
  if (opts.sendReceipts !== false) for (const p of fresh) await sendPaymentReceipt(p.id);
  return fresh.length;
}
