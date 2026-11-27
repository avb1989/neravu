import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { startSignup } from "@/app/actions/auth";
import { emailEnabled } from "@/lib/email";
import { getT } from "@/lib/i18n/server";
import { cleanReferralCode } from "@/lib/billing-rules";

export const metadata = { title: "Create account" };

/** Sign-up, step 1 of 3: only the mobile number and the email. */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ref = cleanReferralCode((await searchParams).ref);
  if (await currentActor()) redirect("/dashboard");
  const { t } = await getT();
  const mail = emailEnabled();
  return (
    <>
      <p className="text-sm font-semibold text-muted" data-testid="signup-step">{t("suStep", { n: "1" })}</p>
      <h1 className="text-2xl font-bold text-brand-900">{t("createOwnerTitle")}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t("signupSub")}</p>
      <ActionForm action={startSignup} submitLabel={mail ? t("otpSendCode") : t("suContinue")} submitClassName="btn-primary w-full">
        {ref && <input type="hidden" name="ref" value={ref} />}
        <Field label={t("loginMobile")}>
          <input className="input" name="phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder={t("suMobilePh")} required />
        </Field>
        <Field label={mail ? t("emailRequiredLbl") : t("emailOptional")}>
          <input className="input" name="email" type="email" autoComplete="email" placeholder={t("suEmailPh")} required={mail} />
        </Field>
      </ActionForm>
      <p className="mt-6 text-sm text-muted">
        {t("haveAccount")}{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          {t("login")}
        </Link>
      </p>
    </>
  );
}
