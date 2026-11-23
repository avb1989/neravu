export type PayMode = "NONE" | "UPI" | "QR" | "RAZORPAY";
export const PAY_MODES: PayMode[] = ["NONE", "UPI", "QR", "RAZORPAY"];

/** Pays straight to the owner's UPI ID: with the ID shown (UPI), or with the owner's own QR code shown (QR). */
export const isUpiMode = (mode: string): boolean => mode === "UPI" || mode === "QR";

/** Can tenants be given an online pay link, given how this owner chose to be paid? */
export function payLinksOn(o: { paymentMode: string; upiId: string | null; razorpayEnabled: boolean }): boolean {
  return (isUpiMode(o.paymentMode) && !!o.upiId) || (o.paymentMode === "RAZORPAY" && o.razorpayEnabled);
}
