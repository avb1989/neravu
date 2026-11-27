"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { str } from "@/lib/forms";
import { asLang } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { checkOtp, startOtp } from "@/lib/email-otp";
import { phoneTaken } from "@/lib/phone-taken";
import { tooMany } from "@/lib/throttle";
import { SIGNUP_COOKIE } from "@/lib/signup-cookie";
import { SIGNUP_TICKET_COOKIE, signTicket } from "@/lib/signup-ticket";
import type { FormState } from "@/components/action-form";

type Waiting = { phone: string; phoneKey: string; lang: string };
const REASON = { bad: "otpBad", expired: "otpExpired", locked: "otpLocked", none: "otpNone" } as const;

/** Step 2 of 3: the code is right, so the email is proven. The person carries on to name and password (nothing is saved yet). */
export async function verifySignupCode(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const jar = await cookies();
  const id = jar.get(SIGNUP_COOKIE)?.value;
  if (!id) return { error: t("otpNone") };
  if (await tooMany("signup-verify", 20, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const r = await checkOtp({ id }, str(fd, "code"));
  if (!r.ok) return { error: t(REASON[r.reason]) };
  const w = r.payload as Waiting;
  // Someone may have taken the mobile or email while the code was on its way.
  if ((await phoneTaken(w.phoneKey)) || (await db.owner.findUnique({ where: { email: r.email } }))) return { error: t("errExists") };
  jar.set(SIGNUP_TICKET_COOKIE, signTicket({ phone: w.phone, phoneKey: w.phoneKey, email: r.email, verified: true, lang: w.lang }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 60 });
  jar.delete(SIGNUP_COOKIE);
  redirect("/signup/details");
}

/** "Send a new code": the old one stops working. */
export async function resendSignupCode(): Promise<FormState> {
  const { t } = await getT();
  const id = (await cookies()).get(SIGNUP_COOKIE)?.value;
  const row = id ? await db.emailOtp.findUnique({ where: { id } }) : null;
  if (!row || row.purpose !== "SIGNUP") return { error: t("otpNone") };
  if (await tooMany("signup-otp", 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const w = row.payload as Waiting;
  // The new code replaces the old one; the cookie follows it.
  const newId = await startOtp({ purpose: "SIGNUP", email: row.email, subject: row.email, payload: w, lang: asLang(w.lang) });
  if (!newId) return { error: t("otpNotSent") };
  (await cookies()).set(SIGNUP_COOKIE, newId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 60 });
  return { ok: t("otpResent"), at: Date.now() };
}

/** "Use a different email": forget the waiting sign-up and go back to the form. */
export async function cancelSignup() {
  const jar = await cookies();
  jar.delete(SIGNUP_COOKIE);
  jar.delete(SIGNUP_TICKET_COOKIE);
  redirect("/signup");
}
