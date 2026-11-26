"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { currentOwner } from "@/lib/auth";
import { consumeToken, createToken } from "@/lib/auth-tokens";
import { emailEnabled, sendEmail } from "@/lib/email";
import { str } from "@/lib/forms";
import { revalidatePath } from "next/cache";
import { checkOtp, maskEmail, startOtp } from "@/lib/email-otp";
import { asLang, makeT, type Lang } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { tooMany } from "@/lib/throttle";
import { appOrigin } from "@/lib/url";
import type { FormState } from "@/components/action-form";

async function sendVerification(owner: { id: string; name: string; email: string | null; language: string }) {
  if (!owner.email) return false;
  const t = makeT(asLang(owner.language) as Lang);
  const raw = await createToken(owner.id, "VERIFY");
  const url = `${await appOrigin()}/verify-email/${raw}`;
  return sendEmail({
    to: owner.email,
    subject: t("emailVerifySubject"),
    text: t("emailVerifyBody", { name: owner.name.split(" ")[0], url }),
  });
}

/** Settings, Email: send the owner a test email, so they can see that email works before real tenants depend on it. */
export async function sendTestEmail(): Promise<FormState> {
  const owner = await currentOwner();
  if (!owner) return { error: "Not signed in" };
  const { t } = await getT();
  if (!emailEnabled()) return { error: t("emTileOff") };
  if (!owner.email) return { error: t("emTestNoAddress") };
  if (await tooMany(`test-mail:${owner.id}`, 5, 60 * 60 * 1000)) return { error: t("waErrTooMany") };
  const ot = makeT(asLang(owner.language) as Lang);
  const ok = await sendEmail({ to: owner.email, subject: ot("emTestSubject"), text: ot("emTestBody") });
  return ok ? { ok: t("emTestSent", { email: owner.email }), at: Date.now() } : { error: t("emTestFail") };
}

/** Used by signup: fire and forget, never blocks account creation. */
export async function sendVerificationEmail(owner: { id: string; name: string; email: string; language: string }) {
  if (!emailEnabled()) return;
  await sendVerification(owner).catch(() => false);
}

/** Always answers the same way, so nobody can use this form to find out which emails have accounts. */
export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  if (await tooMany("forgot", 5, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  if (!emailEnabled()) return { error: t("forgotNoEmail") };
  const email = str(fd, "email").toLowerCase();
  const owner = email ? await db.owner.findUnique({ where: { email } }) : null;
  if (owner?.email) {
    // At most one fresh link per minute per account.
    const recent = await db.authToken.findFirst({
      where: { ownerId: owner.id, kind: "RESET", createdAt: { gt: new Date(Date.now() - 60_000) } },
    });
    if (!recent) {
      const ot = makeT(asLang(owner.language));
      const raw = await createToken(owner.id, "RESET");
      const url = `${await appOrigin()}/reset-password/${raw}`;
      await sendEmail({
        to: owner.email,
        subject: ot("emailResetSubject"),
        text: ot("emailResetBody", { name: owner.name.split(" ")[0], url }),
      });
    }
  }
  return { ok: t("forgotDone"), at: Date.now() };
}

export async function resetPassword(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (password.length < 8) return { error: t("errPassword") };
  if (password !== confirm) return { error: t("resetMismatch") };
  const ownerId = await consumeToken(token, "RESET");
  if (!ownerId) return { error: t("resetBadLink") };
  const now = new Date();
  await db.owner.update({
    where: { id: ownerId },
    data: {
      passwordHash: await bcrypt.hash(password, 10),
      passwordChangedAt: now,
      emailVerifiedAt: now, // they just proved they own the inbox
    },
  });
  // Any other reset links for this account are no longer needed.
  await db.authToken.updateMany({ where: { ownerId, kind: "RESET", usedAt: null }, data: { usedAt: now } });
  redirect("/login?reset=1");
}

export async function resendVerification(_: FormState): Promise<FormState> {
  const { t } = await getT();
  const owner = await currentOwner();
  if (!owner || owner.emailVerifiedAt) return undefined;
  if (await tooMany("verify", 3, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  if (!emailEnabled()) return { error: t("forgotNoEmail") };
  await sendVerification(owner);
  return { ok: t("verifySent"), at: Date.now() };
}

const OTP_REASON = { bad: "otpBad", expired: "otpExpired", locked: "otpLocked", none: "otpNone" } as const;

/** The owner asks for a 6-digit code: for the email they have, or for one they just typed (only saved once the code is right). */
export async function startOwnerEmailCode(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const owner = await currentOwner();
  if (!owner || owner.emailVerifiedAt) return undefined;
  if (!emailEnabled()) return { error: t("forgotNoEmail") };
  const typed = str(fd, "email").toLowerCase();
  const email = typed || owner.email;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t("errEmail") };
  const clash = await db.owner.findUnique({ where: { email }, select: { id: true } });
  if (clash && clash.id !== owner.id) return { error: t("otpEmailTaken") };
  if (await tooMany("owner-otp", 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const id = await startOtp({ purpose: "OWNER_EMAIL", email, subject: owner.id, lang: asLang(owner.language) as Lang });
  if (!id) return { error: t("otpNotSent") };
  return { ok: t("otpSent", { email: maskEmail(email) }), at: Date.now() };
}

/** The owner types the code: the email is saved (if new) and marked verified. */
export async function confirmOwnerEmailCode(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const owner = await currentOwner();
  if (!owner) return undefined;
  if (await tooMany("owner-otp-check", 20, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const r = await checkOtp({ purpose: "OWNER_EMAIL", subject: owner.id }, str(fd, "code"));
  if (!r.ok) return { error: t(OTP_REASON[r.reason]) };
  const clash = await db.owner.findUnique({ where: { email: r.email }, select: { id: true } });
  if (clash && clash.id !== owner.id) return { error: t("otpEmailTaken") };
  await db.owner.update({ where: { id: owner.id }, data: { email: r.email, emailVerifiedAt: new Date() } });
  revalidatePath("/", "layout");
  return { ok: t("otpVerified"), at: Date.now() };
}

/** Consumes a verification link; returns whether it worked. */
export async function verifyEmailToken(token: string): Promise<boolean> {
  const ownerId = await consumeToken(token, "VERIFY");
  if (!ownerId) return false;
  await db.owner.update({ where: { id: ownerId }, data: { emailVerifiedAt: new Date() } });
  return true;
}
