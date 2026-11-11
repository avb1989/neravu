/**
 * The numbers people read out and quote. Each comes from a counter shared by every owner and is never reused, so a code
 * points to exactly one owner, property, tenant or payment in all of Neravu.
 *  - Owner:    O0012          (Owner.ownerNo)
 *  - Property: P0034          (Property.propertyNo)
 *  - Tenant:   O0012-P0034-T000123: his owner, his property when he was added, and his own number (Tenant.tenantNo).
 *              The database writes it into Tenant.code when the tenant is added and never changes it, so it stays the same
 *              if he later moves to another property.
 *  - Payment:  NVP-000123     the payment's own number (Payment.id). It is the receipt number too.
 */
const pad = (n: number, w: number) => String(Math.max(0, Math.trunc(n))).padStart(w, "0");

export const ownerCode = (ownerNo: number): string => `O${pad(ownerNo, 4)}`;
export const propertyCode = (propertyNo: number): string => `P${pad(propertyNo, 4)}`;
export const composeTenantCode = (ownerNo: number, propertyNo: number, tenantNo: number): string => `${ownerCode(ownerNo)}-${propertyCode(propertyNo)}-T${pad(tenantNo, 6)}`;
export const paymentRef = (paymentId: number): string => `NVP-${pad(paymentId, 6)}`;

export type ParsedCode = { kind: "tenant"; code: string } | { kind: "tenant"; n: number } | { kind: "payment"; n: number };

/**
 * Read a typed code back, however it was written: "o12-p34-t123" or "O0012P0034T000123" (a tenant's full ID),
 * "NVT-000123" (the first form of the tenant number) or "NVP 45" (a payment). Anything else: null.
 */
export function parseCode(input: string): ParsedCode | null {
  const full = /^\s*O(\d{1,6})[-\s]?P(\d{1,6})[-\s]?T(\d{1,9})\s*$/i.exec(input);
  if (full) return { kind: "tenant", code: composeTenantCode(Number(full[1]), Number(full[2]), Number(full[3])) };
  const m = /^\s*NV([TP])[-\s]?(\d{1,9})\s*$/i.exec(input);
  if (!m) return null;
  const n = Number(m[2]);
  if (!(n > 0) || !Number.isSafeInteger(n)) return null;
  return m[1].toUpperCase() === "T" ? { kind: "tenant", n } : { kind: "payment", n };
}
