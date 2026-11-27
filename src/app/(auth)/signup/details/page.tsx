import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { finishSignup } from "@/app/actions/auth";
import { cancelSignup } from "@/app/actions/signup-otp";
import { SIGNUP_TICKET_COOKIE, readTicket } from "@/lib/signup-ticket";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Almost done", robots: { index: false, follow: false } };

/** Sign-up, step 3 of 3: name and password. The account is made when this is sent. */
export default async function SignupDetailsPage() {
  const ticket = readTicket((await cookies()).get(SIGNUP_TICKET_COOKIE)?.value);
  if (!ticket) redirect("/signup");
  const { t } = await getT();
  return (
    <div data-testid="signup-details">
      <p className="text-sm font-semibold text-muted" data-testid="signup-step">{t("suStep", { n: "3" })}</p>
      <h1 className="text-2xl font-bold text-brand-900">{t("suDetailsTitle")}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t("suDetailsSub")}</p>
      <ActionForm action={finishSignup} submitLabel={t("createAccount")} submitClassName="btn-primary w-full">
        <Field label={t("yourName")}>
          <input className="input" name="name" autoComplete="name" placeholder={t("suNamePh")} required />
        </Field>
        <Field label={t("password")}>
          <PasswordInput name="password" autoComplete="new-password" minLength={8} placeholder={t("suPwPh")} required />
        </Field>
      </ActionForm>
      <form action={cancelSignup} className="mt-4">
        <button type="submit" className="w-full text-center text-sm font-medium text-brand-600 hover:underline">
          {t("otpChangeEmail")}
        </button>
      </form>
    </div>
  );
}
