import "server-only";
import { createHmac, randomInt } from "node:crypto";
import { db } from "./db";
import { sendEmail } from "./email";
import { asLang, makeT, type Lang } from "./i18n";

/**
 * Proving someone owns an email address: we email a 6-digit code, they type it back. A code works for 10 minutes and for 5 wrong tries,
 * and asking for a new one cancels the old one. Only a hash of the code is stored.
 */
export type OtpPurpose = "SIGNUP" | "OWNER_EMAIL" | "JOIN";
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_TRIES = 5;

const secret = () => (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16 ? process.env.AUTH_SECRET : "neravu-dev-only-secret-do-not-use");
export const hashOtp = (id: string, code: string) => createHmac("sha256", secret()).update(`${id}:${code}`).digest("hex");
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const cleanCode = (raw: string) => raw.replace(/\D/g, "").slice(0, 6);

/** Make a code for an email, cancel any earlier one for the same purpose and subject, and email it. Returns the row id, or null if the email could not be sent. */
export async function startOtp(o: { purpose: OtpPurpose; email: string; subject: string; payload?: object; lang: Lang }): Promise<string | null> {
  const email = o.email.trim().toLowerCase();
  const code = newCode();
  const subject = o.subject;
  await db.emailOtp.updateMany({ where: { purpose: o.purpose, subject, usedAt: null }, data: { usedAt: new Date() } });
  const row = await db.emailOtp.create({ data: { purpose: o.purpose, email, subject, codeHash: "", payload: o.payload ?? undefined, expiresAt: new Date(Date.now() + OTP_TTL_MS) }, select: { id: true } });
  await db.emailOtp.update({ where: { id: row.id }, data: { codeHash: hashOtp(row.id, code) } });
  const t = makeT(asLang(o.lang));
  const sent = await sendEmail({ to: email, subject: t("otpSubject", { code }), text: t("otpBody", { code }) });
  if (!sent) {
    await db.emailOtp.update({ where: { id: row.id }, data: { usedAt: new Date() } });
    return null;
  }
  return row.id;
}

export type OtpResult = { ok: true; email: string; payload: unknown } | { ok: false; reason: "bad" | "expired" | "locked" | "none" };

/** Check the code. By row id (sign-up) or by purpose and subject (the latest one). A right code is used up. */
export async function checkOtp(find: { id: string } | { purpose: OtpPurpose; subject: string }, rawCode: string): Promise<OtpResult> {
  const code = cleanCode(rawCode);
  const row =
    "id" in find
      ? await db.emailOtp.findUnique({ where: { id: find.id } })
      : await db.emailOtp.findFirst({ where: { purpose: find.purpose, subject: find.subject, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!row || row.usedAt) return { ok: false, reason: "none" };
  if (row.expiresAt <= new Date()) return { ok: false, reason: "expired" };
  if (row.tries >= OTP_MAX_TRIES) return { ok: false, reason: "locked" };
  if (code.length !== 6 || hashOtp(row.id, code) !== row.codeHash) {
    await db.emailOtp.update({ where: { id: row.id }, data: { tries: { increment: 1 } } });
    return { ok: false, reason: row.tries + 1 >= OTP_MAX_TRIES ? "locked" : "bad" };
  }
  const used = await db.emailOtp.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
  if (used.count !== 1) return { ok: false, reason: "none" };
  return { ok: true, email: row.email, payload: row.payload };
}

/** a***@gmail.com, for showing where the code went. */
export function maskEmail(email: string): string {
  const [u, d] = email.split("@");
  if (!d) return email;
  return `${u.slice(0, 1)}${"*".repeat(Math.max(1, Math.min(u.length - 1, 4)))}@${d}`;
}
