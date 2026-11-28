/**
 * Where a tenant pays rent. Each property can have its own UPI ID (and, when the owner takes payment with a QR, its own QR);
 * a property with none uses the owner's main ones. Razorpay and the pay mode itself stay one for the whole owner.
 */
export type PayTarget = { upiId: string | null; payQr: string | null };

export function payTo(owner: { upiId: string | null; payQr?: string | null }, property?: { upiId: string | null; payQr?: string | null } | null): PayTarget {
  // A property's own UPI ID comes with its own QR (or none): never the owner's QR, which would pay the main account.
  if (property?.upiId) return { upiId: property.upiId, payQr: property.payQr ?? null };
  return { upiId: owner.upiId, payQr: owner.payQr ?? null };
}
