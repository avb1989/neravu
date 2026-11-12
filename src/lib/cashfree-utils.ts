import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Cashfree signs a webhook with the account's Secret Key: base64( HMAC-SHA256( timestamp + rawBody ) ), sent in
 * `x-webhook-signature`, with the timestamp in `x-webhook-timestamp`.
 */
export function verifySignature(rawBody: string, timestamp: string | null, signature: string | null, secret: string): boolean {
  if (!timestamp || !signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(timestamp + rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Link ids carry the tenant: `nv_<tenantId>_<time>`. Cashfree allows letters, digits, _ and -, 50 characters at most. */
export function makeLinkId(tenantId: string, now = Date.now()): string {
  return `nv_${tenantId.replace(/[^A-Za-z0-9]/g, "").slice(0, 30)}_${now.toString(36)}`;
}

export function tenantFromLinkId(linkId: string): string | null {
  const m = /^nv_([A-Za-z0-9]{1,30})_[a-z0-9]+$/.exec(linkId);
  return m ? m[1] : null;
}

export type PaidLink = { linkId: string; tenantId: string; chargeId: string | null; amountRupees: number; amountPaise: number };

/** What we need out of a `PAYMENT_LINK_EVENT` webhook whose link is fully paid. Anything else, or anything malformed: null. */
export function parsePaidLink(body: unknown): PaidLink | null {
  const b = body as { type?: unknown; data?: Record<string, unknown> };
  if (!b || b.type !== "PAYMENT_LINK_EVENT" || !b.data) return null;
  const d = b.data;
  if (String(d.link_status ?? "").toUpperCase() !== "PAID") return null;
  const linkId = typeof d.link_id === "string" ? d.link_id : null;
  const tenantId = linkId ? tenantFromLinkId(linkId) : null;
  const notes = d.link_notes as Record<string, unknown> | undefined;
  const chargeId = typeof notes?.chargeId === "string" && /^[A-Za-z0-9]{1,40}$/.test(notes.chargeId) ? notes.chargeId : null;
  const paid = Number(d.link_amount_paid ?? d.link_amount);
  if (!linkId || !tenantId || !Number.isFinite(paid) || paid <= 0 || paid > 10_000_000) return null;
  const amountPaise = Math.round(paid * 100);
  return { linkId, tenantId, chargeId, amountRupees: Math.floor(amountPaise / 100), amountPaise };
}
