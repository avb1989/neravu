/** UPI helpers. Money moves directly to the owner's UPI ID; Neravu never touches it. */

export function isValidUpiId(v: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/.test(v);
}

type LinkOpts = { upiId: string; name: string; amount: number | string; note: string; ref?: string };

/** Always rupees with two decimals ("7000" becomes "7000.00"): some apps refuse a link whose amount is written another way. */
const money = (a: number | string) => {
  const n = Number(a);
  return Number.isFinite(n) ? n.toFixed(2) : String(a);
};

/** The same payment as app-specific links. On iPhone `upi://` is claimed by WhatsApp (and others), so each UPI app is opened by its own link. */
export function upiAppLinks(opts: LinkOpts): { key: string; name: string; href: string }[] {
  const q = upiLink(opts).slice("upi://pay?".length);
  return [
    { key: "gpay", name: "Google Pay", href: `gpay://upi/pay?${q}` },
    { key: "phonepe", name: "PhonePe", href: `phonepe://pay?${q}` },
    { key: "paytm", name: "Paytm", href: `paytmmp://pay?${q}` },
    { key: "bhim", name: "BHIM", href: `bhim://upi/pay?${q}` },
  ];
}

/** An iPhone or iPad (not Android, not a computer). */
export const isIos = (userAgent: string | null): boolean => /iPhone|iPad|iPod/i.test(userAgent ?? "");

/** `upi://pay` deep link understood by GPay, PhonePe, Paytm, BHIM and others. */
export function upiLink(opts: LinkOpts): string {
  const q = [
    ["pa", opts.upiId],
    ["pn", opts.name],
    ["am", money(opts.amount)],
    ["cu", "INR"],
    // A transaction reference (letters and digits only) is part of a complete payment link; apps are stricter without it.
    ...(opts.ref ? [["tr", opts.ref.replace(/[^A-Za-z0-9]/g, "").slice(0, 35)]] : []),
    ["tn", opts.note.slice(0, 50)],
  ]
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");
  return `upi://pay?${q}`;
}
