import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * A tenant who fills the Join form proves their email with a 6-digit code first. The proof they carry to the Submit button is signed: it names the
 * email and the PG, works for 30 minutes, and cannot be made up or moved to another email.
 */
export const JOIN_PROOF_TTL_MS = 30 * 60 * 1000;

const secret = () => (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16 ? process.env.AUTH_SECRET : "neravu-dev-only-secret-do-not-use");
const norm = (email: string) => email.trim().toLowerCase();
const mac = (body: string) => createHmac("sha256", secret()).update(`join-email:${body}`).digest("base64url");

export function signJoinEmail(propertyId: string, email: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ p: propertyId, e: norm(email), x: now + JOIN_PROOF_TTL_MS })).toString("base64url");
  return `${body}.${mac(body)}`;
}

/** True when the proof is genuine, not expired, and for this PG and this email. */
export function joinEmailProven(proof: string | undefined | null, propertyId: string, email: string, now = Date.now()): boolean {
  if (!proof) return false;
  const [body, sig] = proof.split(".");
  if (!body || !sig) return false;
  const want = mac(body);
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return false;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { p?: string; e?: string; x?: number };
    return t.p === propertyId && t.e === norm(email) && typeof t.x === "number" && t.x >= now;
  } catch {
    return false;
  }
}
