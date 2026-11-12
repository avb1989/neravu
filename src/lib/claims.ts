import "server-only";
import { db } from "./db";
import { closeStaleAmounts } from "./payamount-db";

/** A payment was recorded for this tenant: any "I've paid" waiting for the owner is settled by it. */
export async function closePendingClaims(tenantId: string, paymentId: number | null, by: string, chargeId?: string) {
  // A claim is for one charge. When the payment says which charge it settled, only that charge's claims close.
  await db.paymentClaim.updateMany({
    where: { tenantId, status: "PENDING", ...(chargeId ? { OR: [{ chargeId }, { chargeId: null }] } : {}) },
    data: { status: "CONFIRMED", paymentId, resolvedBy: by, resolvedAt: new Date() },
  });
  const left = await db.paymentClaim.count({ where: { tenantId, status: "PENDING" } });
  if (left === 0) await db.tenant.update({ where: { id: tenantId }, data: { payClaimedAt: null } });
  await closeStaleAmounts(tenantId);
}

/** UTRs are 12 digits; accept what people type (spaces, dashes) and keep only a sane value. */
export function cleanUtr(raw: string): string | null {
  const d = raw.replace(/[\s-]/g, "");
  return /^[A-Za-z0-9]{6,30}$/.test(d) ? d : null;
}
