/**
 * The numbers people read out and quote. Each comes from a counter shared by every owner and is never reused, so a code
 * points to exactly one owner, property, tenant or payment in all of Neravu.
 *  - Owner:    N12            (Owner.ownerNo)
 *  - Property: P34            (Property.propertyNo)
 *  - Tenant:   N12-P34-T123: his owner, his property when he was added, and his own number (Tenant.tenantNo).
 *              The database writes it into Tenant.code when the tenant is added and never changes it, so it stays the same
 *              if he later moves to another property.
 *  - Payment:  NVP-123        the payment's own number (Payment.id). It is the receipt number too.
 */
/** Plain numbers: no leading zeros, so the codes stay short and easy to say. */
const num = (n: number) => String(Math.max(0, Math.trunc(n)));

export const ownerCode = (ownerNo: number): string => `N${num(ownerNo)}`;
export const propertyCode = (propertyNo: number): string => `P${num(propertyNo)}`;
export const composeTenantCode = (ownerNo: number, propertyNo: number, tenantNo: number): string => `${ownerCode(ownerNo)}-${propertyCode(propertyNo)}-T${num(tenantNo)}`;
export const paymentRef = (paymentId: number): string => `NVP-${num(paymentId)}`;

/**
 * A tenant ID as people should see it, whatever form it was stored in: zeros dropped and the owner letter N
 * ("O0043-P0040-T000302" is shown as "N43-P40-T302"). The stored value is never changed.
 */
export const tenantCodeText = (code: string): string => {
  const m = /^[NO]0*(\d+)-P0*(\d+)-T0*(\d+)$/i.exec(code.trim());
  return m ? `N${m[1]}-P${m[2]}-T${m[3]}` : code;
};

export type ParsedCode = { kind: "tenant"; code: string; n?: number } | { kind: "tenant"; n: number } | { kind: "payment"; n: number };

/**
 * Read a typed code back, however it was written: "n12-p34-t123" or "N12P34T123" (the old "O" owner letter is still understood) (a tenant's full ID),
 * "NVT-000123" (the first form of the tenant number) or "NVP 45" (a payment). Anything else: null.
 */
export function parseCode(input: string): ParsedCode | null {
  const full = /^\s*[NO](\d{1,6})[-\s]?P(\d{1,6})[-\s]?T(\d{1,9})\s*$/i.exec(input);
  if (full) return { kind: "tenant", code: composeTenantCode(Number(full[1]), Number(full[2]), Number(full[3])), n: Number(full[3]) };
  const m = /^\s*NV([TP])[-\s]?(\d{1,9})\s*$/i.exec(input);
  if (!m) return null;
  const n = Number(m[2]);
  if (!(n > 0) || !Number.isSafeInteger(n)) return null;
  return m[1].toUpperCase() === "T" ? { kind: "tenant", n } : { kind: "payment", n };
}

/**
 * A charge's reference: one letter for the kind and its own number. The number comes from one counter for every
 * charge of every tenant and owner, never reused, so the number alone points to exactly one charge in all of Neravu.
 *   R-540 rent   D-541 deposit   E-542 electricity   M-543 maintenance   C-544 anything else
 */
const KIND_LETTER: Record<string, string> = { RENT: "R", DEPOSIT: "D", ELECTRICITY: "E", MAINTENANCE: "M" };
export const chargeRef = (type: string, chargeNo: number): string => `${KIND_LETTER[type] ?? "C"}-${num(chargeNo)}`;

/** Read a typed charge reference ("r-540", "R540", "d 12"): the number, or null. */
export function parseChargeRef(input: string): number | null {
  const m = /(?:^|[^A-Za-z0-9])([RDEMC])[-\s]?0*(\d{1,9})(?![A-Za-z0-9])/i.exec(input);
  if (!m) return null;
  const n = Number(m[2]);
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}
