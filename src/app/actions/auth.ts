"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { cookies } from "next/headers";
import { getT } from "@/lib/i18n/server";
import { clientIp, noteHit, overLimit, tooMany } from "@/lib/throttle";
import { sendVerificationEmail } from "./account";
import { emailEnabled } from "@/lib/email";
import { startOtp } from "@/lib/email-otp";
import { SIGNUP_COOKIE } from "@/lib/signup-cookie";
import { LANG_COOKIE, asLang } from "@/lib/i18n";
import { db } from "@/lib/db";
import { str } from "@/lib/forms";
import { nameMatches, normName } from "@/lib/login";
import { normPhone } from "@/lib/phone";
import { phoneTaken } from "@/lib/phone-taken";
import { endSession, startSession } from "@/lib/auth";
import { alertAdminNewSignup } from "@/lib/admin-alert";
import type { FormState } from "@/components/action-form";

const signupSchema = (t: Awaited<ReturnType<typeof getT>>["t"]) =>
  z.object({
    name: z.string().trim().min(2, t("errName")).max(80),
    phone: z.string().trim(),
    email: z.union([z.literal(""), z.email(t("errEmail")).trim().toLowerCase()]).optional(),
    password: z.string().min(8, t("errPassword")),
  });

export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const { t, lang } = await getT();
  const parsed = signupSchema(t).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, password } = parsed.data;
  const phoneKey = normPhone(parsed.data.phone);
  if (!phoneKey) return { error: t("errMobile") };
  if (await phoneTaken(phoneKey)) return { error: t("errMobileTaken") };
  const email = parsed.data.email || null;
  if (emailEnabled() && !email) return { error: t("errEmail") };
  if (email && (await db.owner.findUnique({ where: { email } }))) return { error: t("errExists") };
  // With email on, nothing is saved until the person types the 6-digit code we email: no account is made for an address that is not theirs.
  if (email && emailEnabled()) {
    if (await tooMany("signup-otp", 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
    const id = await startOtp({ purpose: "SIGNUP", email, subject: email, payload: { name, phone: parsed.data.phone, phoneKey, passwordHash: await bcrypt.hash(password, 10), lang }, lang });
    if (!id) return { error: t("otpNotSent") };
    (await cookies()).set(SIGNUP_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 60 });
    redirect("/signup/verify");
  }
  // A new account waits for approval from the person who runs Neravu: nobody is signed in, and the sign-up is told to the admin by WhatsApp.
  const owner = await db.owner.create({
    data: { name, email, phone: parsed.data.phone, phoneKey, passwordHash: await bcrypt.hash(password, 10), language: lang, approvalStatus: "PENDING" },
  });
  if (email) await sendVerificationEmail({ id: owner.id, name: owner.name, email, language: lang });
  await alertAdminNewSignup({ name: owner.name, phone: parsed.data.phone });
  redirect("/signup/pending");
}

// Compared when nobody matched, so a wrong number takes as long to answer as a wrong password.
const NO_HASH = "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinva";

/**
 * Public: one sign-in for owners and caretakers. Mobile, name and password are all required and all
 * must match. The name may be the full name or the first name, in any case.
 */
export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const phone = normPhone(str(fd, "phone"));
  const name = str(fd, "name");
  const password = String(fd.get("password") ?? "");
  if (!phone) return { error: t("errMobile") };
  if (normName(name).length < 2) return { error: t("errLoginName") };
  if (!password) return { error: t("errLoginPassword") };
  // Only wrong tries count, and they count against that mobile number (and, loosely, the address), so a
  // PG where the owner and caretakers share one wifi is never locked out by people signing in correctly.
  const ip = await clientIp();
  const keys = [`login:${phone}`, `login-ip:${ip}`];
  if (overLimit(keys[0], 8, 15 * 60 * 1000) || overLimit(keys[1], 40, 15 * 60 * 1000)) return { error: t("errTooManyLogin") };

  const [owner, staff] = await Promise.all([
    db.owner.findUnique({ where: { phoneKey: phone }, select: { id: true, name: true, passwordHash: true, language: true, blockedAt: true, approvalStatus: true } }),
    db.staff.findUnique({ where: { phone }, include: { owner: { select: { language: true, blockedAt: true, approvalStatus: true } } } }),
  ]);
  const setLang = async (l: string) =>
    (await cookies()).set(LANG_COOKIE, asLang(l), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });

  if (owner && nameMatches(name, owner.name) && (await bcrypt.compare(password, owner.passwordHash))) {
    if (owner.blockedAt) return { error: t("errPaused") };
    if (owner.approvalStatus === "PENDING") return { error: t("errPending") };
    if (owner.approvalStatus === "REJECTED") return { error: t("errRejected") };
    await db.owner.update({ where: { id: owner.id }, data: { lastLoginAt: new Date() } });
    // Open in the language the owner last chose, on any device.
    await setLang(owner.language);
    await startSession(owner.id);
    redirect("/dashboard");
  }
  if (staff && staff.active && nameMatches(name, staff.name) && (await bcrypt.compare(password, staff.passwordHash))) {
    if (staff.owner.blockedAt) return { error: t("errPaused") };
    if (staff.owner.approvalStatus !== "APPROVED") return { error: t("errPending") };
    await db.staff.update({ where: { id: staff.id }, data: { lastLoginAt: new Date() } });
    await setLang(staff.owner.language);
    await startSession(staff.ownerId, staff.id);
    redirect("/dashboard");
  }
  if (!owner && !staff) await bcrypt.compare(password, NO_HASH);
  keys.forEach(noteHit);
  return { error: t("errLogin") };
}

export async function logout() {
  await endSession();
  redirect("/login");
}
