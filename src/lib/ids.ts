/**
 * The numbers people read out and quote. Both come from counters that serve every owner at once and are never reused, so
 * a tenant number or a payment reference points to exactly one tenant or payment in all of Neravu.
 *  - Tenant: NVT-000123, from Tenant.tenantNo (a database sequence).
 *  - Payment: NVP-000123, the payment's own number (Payment.id, also a sequence). It is the receipt number too.
 */
const pad = (n: number) => String(Math.max(0, Math.trunc(n))).padStart(6, "0");

export const tenantCode = (tenantNo: number): string => `NVT-${pad(tenantNo)}`;
export const paymentRef = (paymentId: number): string => `NVP-${pad(paymentId)}`;

/** Read a typed code back: "nvt-000123", "NVT000123" or " NVP-45 " -> { kind, n }. Anything else: null. */
export function parseCode(input: string): { kind: "tenant" | "payment"; n: number } | null {
  const m = /^\s*NV([TP])[-\s]?(\d{1,9})\s*$/i.exec(input);
  if (!m) return null;
  const n = Number(m[2]);
  return n > 0 && Number.isSafeInteger(n) ? { kind: m[1].toUpperCase() === "T" ? "tenant" : "payment", n } : null;
}
