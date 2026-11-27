import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Sign-up is three short steps (mobile and email, the emailed code, then name and password). When the first two are done, the person holds a signed
 * ticket in a cookie that says "this mobile (and this email, if it was proven) may now finish": the account is made only in the last step.
 * The ticket works for 30 minutes and cannot be changed or made up (it is signed).
 */
export const SIGNUP_TICKET_COOKIE = "nv_signup_ok";
export const TICKET_TTL_MS = 30 * 60 * 1000;

export type SignupTicket = { phone: string; phoneKey: string; email: string | null; verified: boolean; lang: string };

const secret = () => (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16 ? process.env.AUTH_SECRET : "neravu-dev-only-secret-do-not-use");
const mac = (body: string) => createHmac("sha256", secret()).update(`signup-ticket:${body}`).digest("base64url");

export function signTicket(t: SignupTicket, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ ...t, exp: now + TICKET_TTL_MS })).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function readTicket(raw: string | undefined, now = Date.now()): SignupTicket | null {
  if (!raw) return null;
  const [body, sig] = raw.split(".");
  if (!body || !sig) return null;
  const want = mac(body);
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SignupTicket & { exp: number };
    if (typeof t.exp !== "number" || t.exp < now || typeof t.phoneKey !== "string" || typeof t.phone !== "string") return null;
    return { phone: t.phone, phoneKey: t.phoneKey, email: t.email ?? null, verified: !!t.verified, lang: t.lang };
  } catch {
    return null;
  }
}
