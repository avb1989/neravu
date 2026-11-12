import "server-only";
import { makeLinkId } from "./cashfree-utils";

// Each owner uses their OWN Cashfree account, so money goes straight to them, never through Neravu.
export type CashfreeCreds = { appId: string; secret: string; env: "TEST" | "PROD" };
const API_VERSION = "2023-08-01";
const base = (env: "TEST" | "PROD") => process.env.CASHFREE_API_BASE ?? (env === "PROD" ? "https://api.cashfree.com" : "https://sandbox.cashfree.com");

export class CashfreeError extends Error {
  constructor(public code: "auth" | "failed") {
    super(code);
  }
}

async function call(path: string, c: CashfreeCreds, init?: RequestInit) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    return await fetch(`${base(c.env)}${path}`, {
      ...init,
      signal: ctl.signal,
      headers: { "x-client-id": c.appId, "x-client-secret": c.secret, "x-api-version": API_VERSION, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new CashfreeError("failed");
  } finally {
    clearTimeout(timer);
  }
}

/** Live check that the keys belong to a working Cashfree account: asking for a link that does not exist is "not found" with good keys, "unauthorised" with bad ones. */
export async function testCredentials(c: CashfreeCreds): Promise<"ok" | "auth" | "failed"> {
  try {
    const res = await call("/pg/links/neravu_key_check", c);
    if (res.status === 401 || res.status === 403) return "auth";
    return res.ok || res.status === 404 ? "ok" : "failed";
  } catch {
    return "failed";
  }
}

/** One-off payment link for a fixed amount. The tenant is in the link id, which comes back on the webhook. */
export async function createPaymentLink(
  c: CashfreeCreds,
  o: { amountRupees: number; tenantId: string; chargeId?: string; name: string; phone: string; description: string; returnUrl: string; notifyUrl: string },
): Promise<{ url: string }> {
  const digits = o.phone.replace(/\D/g, "").slice(-10);
  const res = await call("/pg/links", c, {
    method: "POST",
    body: JSON.stringify({
      link_id: makeLinkId(o.tenantId),
      link_amount: o.amountRupees,
      link_currency: "INR",
      link_purpose: o.description.slice(0, 100),
      customer_details: { customer_name: o.name.slice(0, 100), customer_phone: digits.length === 10 ? digits : "9999999999" },
      link_partial_payments: false,
      link_notify: { send_sms: false, send_email: false },
      link_auto_reminders: false,
      link_meta: { return_url: o.returnUrl, notify_url: o.notifyUrl },
      link_notes: { tenantId: o.tenantId, ...(o.chargeId ? { chargeId: o.chargeId } : {}) },
    }),
  });
  if (res.status === 401 || res.status === 403) throw new CashfreeError("auth");
  if (!res.ok) throw new CashfreeError("failed");
  const url = ((await res.json()) as { link_url?: unknown }).link_url;
  // Only https links go to tenants (a test server may use http when CASHFREE_API_BASE is overridden).
  const allowed = typeof url === "string" && (url.startsWith("https://") || (!!process.env.CASHFREE_API_BASE && url.startsWith(process.env.CASHFREE_API_BASE)));
  if (typeof url !== "string" || !allowed) throw new CashfreeError("failed");
  return { url };
}
