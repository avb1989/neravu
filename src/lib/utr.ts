import "server-only";
import { db } from "./db";

/** A UTR / UPI reference as people type or read it: no spaces, upper case. */
export const normUtr = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, "").toUpperCase();

/**
 * The payment that already carries this UTR for this owner, however it came in (My PG screenshot,
 * WhatsApp screenshot, typed by hand, a bank alert). One bank transaction can only ever be one payment.
 */
export async function paymentByUtr(ownerId: string, utr: string | null | undefined) {
  const u = normUtr(utr);
  if (u.length < 6) return null;
  return db.payment.findFirst({
    where: { tenant: { ownerId }, amount: { gt: 0 }, reference: { equals: u, mode: "insensitive" } },
    select: { id: true, tenantId: true, amount: true, roundingPaise: true, reconciledAt: true, tenant: { select: { name: true } } },
  });
}
