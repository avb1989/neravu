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
import { rememberLogin } from "@/lib/last-login";
import { SIGNUP_TICKET_COOKIE, readTicket, signTicket } from "@/lib/signup-ticket";
import { LANG_COOKIE, asLang } from "@/lib/i18n";
import { db } from "@/lib/db";
import { str } from "@/lib/forms";
import { nameMatches, normName } from "@/lib/login";
import { normPhone } from "@/lib/phone";
import { phoneTaken } from "@/lib/phone-taken";
import { endSession, startSession } from "@/lib/auth";
import { cleanReferralCode } from "@/lib/billing-rules";
import { alertAdminNewSignup } from "@/lib/admin-alert";
import type { FormState } from "@/components/action-form";

const REF_COOKIE = "nv_ref";
const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 60 };

const startSchema = (t: Awaited<ReturnType<typeof getT>>["t"]) =>
  z.object({
    phone: z.string().trim(),
    email: z.union([z.literal(""), z.email(t("errEmail")).trim().toLowerCase()]).optional(),
  });

/**
 * Sign-up, step 1 of 3: mobile and email. With email on, a 6-digit code goes to the email (step 2). Either way nothing is saved yet: the person
 * carries on to name and password (step 3) and the account is made only there.
 */
export async function startSignup(_: FormState, fd: FormData): Promise<FormState> {
  const { t, lang } = await getT();
  const parsed = startSchema(t).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const phoneKey = normPhone(parsed.data.phone);
  if (!phoneKey) return { error: t("errMobile") };
  if (await phoneTaken(phoneKey)) return { error: t("errMobileTaken") };
  const email = parsed.data.email || null;
  if (emailEnabled() && !email) return { error: t("errEmail") };
  if (email && (await db.owner.findUnique({ where: { email } }))) return { error: t("errExists") };
  const jar = await cookies();
  // A friend's link (/refer/CODE, or the older /signup?ref=CODE) is remembered for 30 days, through the emailed code and the next step.
  const ref = cleanReferralCode(fd.get("ref"));
  if (ref) jar.set(REF_COOKIE, ref, { ...COOKIE_OPTS, maxAge: 30 * 24 * 3600 });
  if (email && emailEnabled()) {
    // The code goes to the email; the details wait in the code's row until it is typed back.
    if (await tooMany("signup-otp", 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
    const id = await startOtp({ purpose: "SIGNUP", email, subject: email, payload: { phone: parsed.data.phone, phoneKey, lang }, lang });
    if (!id) return { error: t("otpNotSent") };
    jar.set(SIGNUP_COOKIE, id, COOKIE_OPTS);
    redirect("/signup/verify");
  }
  // Email is not switched on (testing): nothing to prove, go straight to name and password.
  jar.set(SIGNUP_TICKET_COOKIE, signTicket({ phone: parsed.data.phone, phoneKey, email, verified: false, lang }), COOKIE_OPTS);
  redirect("/signup/details");
}

const finishSchema = (t: Awaited<ReturnType<typeof getT>>["t"]) =>
  z.object({
    name: z.string().trim().min(2, t("errName")).max(80),
    password: z.string().min(8, t("errPassword")),
  });

/** Sign-up, step 3 of 3: name and password. Now the account is made; it waits for approval from the person who runs Neravu. */
export async function finishSignup(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const jar = await cookies();
  const ticket = readTicket(jar.get(SIGNUP_TICKET_COOKIE)?.value);
  if (!ticket) redirect("/signup");
  const parsed = finishSchema(t).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await tooMany("signup-finish", 10, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  // Someone may have taken the mobile or email while this was going on.
  if ((await phoneTaken(ticket.phoneKey)) || (ticket.email && (await db.owner.findUnique({ where: { email: ticket.email } })))) return { error: t("errExists") };
  const owner = await db.owner.create({
    data: {
      name: parsed.data.name,
      email: ticket.email,
      emailVerifiedAt: ticket.verified ? new Date() : null,
      phone: ticket.phone,
      phoneKey: ticket.phoneKey,
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
      language: asLang(ticket.lang),
      approvalStatus: "PENDING",
    },
  });
  // Brought by a friend: written down now, rewarded when this owner's first payment to Neravu is confirmed.
  const refCode = cleanReferralCode(jar.get(REF_COOKIE)?.value);
  if (refCode) {
    const referrer = await db.owner.findUnique({ where: { referralCode: refCode }, select: { id: true } });
    if (referrer && referrer.id !== owner.id) await db.referral.create({ data: { referrerId: referrer.id, friendId: owner.id } }).catch(() => undefined);
    jar.delete(REF_COOKIE);
  }
  if (ticket.email && !ticket.verified) await sendVerificationEmail({ id: owner.id, name: owner.name, email: ticket.email, language: ticket.lang });
  await alertAdminNewSignup({ name: owner.name, phone: ticket.phone });
  jar.delete(SIGNUP_TICKET_COOKIE);
  jar.delete(SIGNUP_COOKIE);
  // So the sign-in page is ready (mobile and name filled in) when the account is approved.
  await rememberLogin(ticket.phoneKey, owner.name);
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
    await rememberLogin(phone, owner.name);
    await startSession(owner.id);
    redirect("/dashboard");
  }
  if (staff && staff.active && nameMatches(name, staff.name) && (await bcrypt.compare(password, staff.passwordHash))) {
    if (staff.owner.blockedAt) return { error: t("errPaused") };
    if (staff.owner.approvalStatus !== "APPROVED") return { error: t("errPending") };
    await db.staff.update({ where: { id: staff.id }, data: { lastLoginAt: new Date() } });
    await setLang(staff.owner.language);
    await rememberLogin(phone, staff.name);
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
