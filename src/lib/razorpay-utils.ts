import { createHmac, timingSafeEqual } from "node:crypto";

/** Razorpay signs the raw webhook body with HMAC-SHA256 using the webhook secret. */
export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Razorpay's payment method -> the methods Neravu records. */
export function mapMethod(method: unknown): "UPI" | "CARD" | "BANK" | "OTHER" {
  switch (method) {
    case "upi":
      return "UPI";
    case "card":
      return "CARD";
    case "netbanking":
      return "BANK";
    default:
      return "OTHER";
  }
}

export type PaidEvent = { paymentId: string; tenantId: string; chargeId: string | null; amountRupees: number; method: "UPI" | "CARD" | "BANK" | "OTHER" };

/** Pull what we need out of a `payment_link.paid` webhook. Returns null for anything else or anything malformed. */
export function parsePaidEvent(body: unknown): PaidEvent | null {
  const b = body as {
    event?: unknown;
    payload?: { payment?: { entity?: Record<string, unknown> }; payment_link?: { entity?: Record<string, unknown> } };
  };
  if (!b || b.event !== "payment_link.paid") return null;
  const pay = b.payload?.payment?.entity;
  const link = b.payload?.payment_link?.entity;
  const paymentId = typeof pay?.id === "string" ? pay.id : null;
  const paise = typeof pay?.amount === "number" ? pay.amount : null;
  const notes = (link?.notes ?? pay?.notes) as Record<string, unknown> | undefined;
  const tenantId = typeof notes?.tenantId === "string" ? notes.tenantId : null;
  const chargeId = typeof notes?.chargeId === "string" && /^[A-Za-z0-9]{1,40}$/.test(notes.chargeId) ? notes.chargeId : null;
  if (!paymentId || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || paise === null || !tenantId) return null;
  if (!Number.isFinite(paise) || paise <= 0 || paise > 10_000_000_00) return null;
  return { paymentId, tenantId, chargeId, amountRupees: Math.round(paise / 100), method: mapMethod(pay?.method) };
}

export type BillingPaidEvent = { paymentId: string; invoiceId: string; amountRupees: number; method: "UPI" | "CARD" | "BANK" | "OTHER"; payer: { contact: string | null; email: string | null; vpa: string | null } };

/** Same as parsePaidEvent, for what an owner pays Neravu (the link carries `notes.invoiceId`). */
export function parseBillingPaid(body: unknown): BillingPaidEvent | null {
  const b = body as { event?: unknown; payload?: { payment?: { entity?: Record<string, unknown> }; payment_link?: { entity?: Record<string, unknown> } } };
  if (!b || b.event !== "payment_link.paid") return null;
  const pay = b.payload?.payment?.entity;
  const link = b.payload?.payment_link?.entity;
  const paymentId = typeof pay?.id === "string" ? pay.id : null;
  const paise = typeof pay?.amount === "number" ? pay.amount : null;
  const notes = (link?.notes ?? pay?.notes) as Record<string, unknown> | undefined;
  const invoiceId = typeof notes?.invoiceId === "string" && /^[A-Za-z0-9]{1,40}$/.test(notes.invoiceId) ? notes.invoiceId : null;
  if (!paymentId || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || paise === null || !invoiceId) return null;
  if (!Number.isFinite(paise) || paise <= 0 || paise > 10_000_000_00) return null;
  const str = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  return { paymentId, invoiceId, amountRupees: Math.round(paise / 100), method: mapMethod(pay?.method), payer: { contact: str(pay?.contact, 20), email: str(pay?.email, 120), vpa: str(pay?.vpa, 80) } };
}

export type BillingRefundEvent = { paymentId: string; amountRupees: number };

/** A refund of an owner's Neravu payment (`refund.processed` / `refund.created`). null for anything else. */
export function parseBillingRefund(body: unknown): BillingRefundEvent | null {
  const b = body as { event?: unknown; payload?: { refund?: { entity?: Record<string, unknown> } } };
  if (!b || (b.event !== "refund.processed" && b.event !== "refund.created")) return null;
  const r = b.payload?.refund?.entity;
  const paymentId = typeof r?.payment_id === "string" ? r.payment_id : null;
  const paise = typeof r?.amount === "number" ? r.amount : null;
  if (!paymentId || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || paise === null || !Number.isFinite(paise) || paise <= 0) return null;
  return { paymentId, amountRupees: Math.round(paise / 100) };
}
