/**
 * The numbers people read out and quote. Each comes from a counter shared by every owner and is never reused, so a code
 * points to exactly one owner, property, tenant or payment in all of Neravu.
 *  - Owner:    O12            (Owner.ownerNo)
 *  - Property: P34            (Property.propertyNo)
 *  - Tenant:   O12-P34-T123: his owner, his property when he was added, and his own number (Tenant.tenantNo).
 *              The database writes it into Tenant.code when the tenant is added and never changes it, so it stays the same
 *              if he later moves to another property.
 *  - Payment:  NVP-123        the payment's own number (Payment.id). It is the receipt number too.
 */
/** Plain numbers: no leading zeros, so the codes stay short and easy to say. */
const num = (n: number) => String(Math.max(0, Math.trunc(n)));

export const ownerCode = (ownerNo: number): string => `O${num(ownerNo)}`;
export const propertyCode = (propertyNo: number): string => `P${num(propertyNo)}`;
export const composeTenantCode = (ownerNo: number, propertyNo: number, tenantNo: number): string => `${ownerCode(ownerNo)}-${propertyCode(propertyNo)}-T${num(tenantNo)}`;
export const paymentRef = (paymentId: number): string => `NVP-${num(paymentId)}`;

export type ParsedCode = { kind: "tenant"; code: string } | { kind: "tenant"; n: number } | { kind: "payment"; n: number };

/**
 * Read a typed code back, however it was written: "o12-p34-t123" or "O12P34T123" (a tenant's full ID),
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
