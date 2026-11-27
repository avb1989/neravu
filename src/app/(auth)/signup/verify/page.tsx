import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { cancelSignup, resendSignupCode, verifySignupCode } from "@/app/actions/signup-otp";
import { maskEmail } from "@/lib/email-otp";
import { SIGNUP_COOKIE } from "@/lib/signup-cookie";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Check your email", robots: { index: false, follow: false } };

/** Step two of sign-up: the 6-digit code we emailed. Nothing is saved until it is right. */
export default async function SignupVerifyPage() {
  const id = (await cookies()).get(SIGNUP_COOKIE)?.value;
  const row = id ? await db.emailOtp.findUnique({ where: { id }, select: { email: true, purpose: true } }) : null;
  if (!row || row.purpose !== "SIGNUP") redirect("/signup");
  const { t } = await getT();
  return (
    <div data-testid="signup-verify">
      <p className="text-sm font-semibold text-muted" data-testid="signup-step">{t("suStep", { n: "2" })}</p>
      <h1 className="text-2xl font-bold text-brand-900">{t("otpTitle")}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t("otpSent", { email: maskEmail(row.email) })}</p>
      <ActionForm action={verifySignupCode} submitLabel={t("otpVerify")} submitClassName="btn-primary w-full">
        <Field label={t("otpCodeLabel")}>
          <input className="input text-center text-2xl tracking-[0.5em]" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus data-testid="otp-code" />
        </Field>
      </ActionForm>
      <div className="mt-4 space-y-3">
        <ActionForm action={resendSignupCode} submitLabel={t("otpResend")} submitClassName="btn-secondary w-full" />
        <form action={cancelSignup}>
          <button type="submit" className="w-full text-center text-sm font-medium text-brand-600 hover:underline">
            {t("otpChangeEmail")}
          </button>
        </form>
      </div>
    </div>
  );
}
