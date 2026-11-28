export type PayMode = "NONE" | "UPI" | "QR" | "RAZORPAY";
export const PAY_MODES: PayMode[] = ["NONE", "UPI", "QR", "RAZORPAY"];

/** Pays straight to the owner's UPI ID: with the ID shown (UPI), or with the owner's own QR code shown (QR). */
export const isUpiMode = (mode: string): boolean => mode === "UPI" || mode === "QR";

/** Can tenants be given an online pay link, given how this owner chose to be paid? A property's own UPI ID counts for the tenants of that property. */
export function payLinksOn(o: { paymentMode: string; upiId: string | null; razorpayEnabled: boolean }, property?: { upiId: string | null } | null): boolean {
  return (isUpiMode(o.paymentMode) && !!(property?.upiId || o.upiId)) || (o.paymentMode === "RAZORPAY" && o.razorpayEnabled);
}
