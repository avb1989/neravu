export type PayMode = "NONE" | "UPI" | "UPI_LINK" | "RAZORPAY";
export const PAY_MODES: PayMode[] = ["NONE", "UPI", "UPI_LINK", "RAZORPAY"];

/** Pays straight to the owner's UPI ID: either with the ID shown (UPI), or with a button that opens a UPI app with the amount filled in (UPI_LINK). */
export const isUpiMode = (mode: string): boolean => mode === "UPI" || mode === "UPI_LINK";

/** Can tenants be given an online pay link, given how this owner chose to be paid? */
export function payLinksOn(o: { paymentMode: string; upiId: string | null; razorpayEnabled: boolean }): boolean {
  return (isUpiMode(o.paymentMode) && !!o.upiId) || (o.paymentMode === "RAZORPAY" && o.razorpayEnabled);
}
