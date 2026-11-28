"use server";

import { db } from "@/lib/db";
import { str } from "@/lib/forms";
import { asLang } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { checkOtp, maskEmail, startOtp } from "@/lib/email-otp";
import { signJoinEmail } from "@/lib/join-email-proof";
import { tooManyKey } from "@/lib/throttle";

/**
 * Public, from the Join form (no login): prove the tenant's email before the form can be sent. "Verify" emails a 6-digit code; the tenant types
 * it back and gets a signed proof that the Submit button then carries. The code works for 10 minutes and 5 tries.
 * Limits are per email and per PG, not per address: the "already staying" link is shared over one Wi-Fi.
 */
const REASON = { bad: "otpBad", expired: "otpExpired", locked: "otpLocked", none: "otpNone" } as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const subjectOf = (propertyId: string, email: string) => `${propertyId}:${email}`;

export type JoinEmailState = { ok?: string; error?: string; proof?: string; sentTo?: string };

export async function sendJoinEmailCode(propertyId: string, fd: FormData): Promise<JoinEmailState> {
  const { t, lang } = await getT();
  const email = str(fd, "email").toLowerCase().slice(0, 120);
  if (!EMAIL.test(email)) return { error: t("errJoinEmail") };
  if (str(fd, "website")) return { ok: t("jvSent", { email: maskEmail(email) }), sentTo: maskEmail(email) };
  if (tooManyKey(`jv-send:${email}`, 4, 15 * 60 * 1000) || tooManyKey(`jv-send-pg:${propertyId.slice(0, 40)}`, 300, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  const property = await db.property.findUnique({ where: { id: propertyId }, select: { id: true } });
  if (!property) return { error: t("errBadLink") };
  const id = await startOtp({ purpose: "JOIN", email, subject: subjectOf(property.id, email), lang: asLang(lang) });
  if (!id) return { error: t("otpNotSent") };
  return { ok: t("jvSent", { email: maskEmail(email) }), sentTo: maskEmail(email) };
}

export async function checkJoinEmailCode(propertyId: string, fd: FormData): Promise<JoinEmailState> {
  const { t } = await getT();
  const email = str(fd, "email").toLowerCase().slice(0, 120);
  if (!EMAIL.test(email)) return { error: t("errJoinEmail") };
  if (tooManyKey(`jv-check:${email}`, 20, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  const r = await checkOtp({ purpose: "JOIN", subject: subjectOf(propertyId, email) }, str(fd, "code"));
  if (!r.ok) return { error: t(REASON[r.reason]) };
  return { ok: t("jvVerified"), proof: signJoinEmail(propertyId, email) };
}
