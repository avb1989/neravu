import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { signup } from "@/app/actions/auth";
import { emailEnabled } from "@/lib/email";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  if (await currentActor()) redirect("/dashboard");
  const { t } = await getT();
  return (
    <>
      <h1 className="text-2xl font-bold text-brand-900">{t("createOwnerTitle")}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t("signupSub")}</p>
      <ActionForm action={signup} submitLabel={t("createAccount")} submitClassName="btn-primary w-full">
        <Field label={t("yourName")}>
          <input className="input" name="name" autoComplete="name" required />
        </Field>
        <Field label={t("loginMobile")} hint={t("signupMobileHint")}>
          <input className="input" name="phone" type="tel" inputMode="numeric" autoComplete="tel" required />
        </Field>
        {emailEnabled() ? (
          <Field label={t("emailRequiredLbl")} hint={t("emailRequiredHint")}>
            <input className="input" name="email" type="email" autoComplete="email" required />
          </Field>
        ) : (
          <Field label={t("emailOptional")}>
            <input className="input" name="email" type="email" autoComplete="email" />
          </Field>
        )}
        <Field label={t("password")} hint={t("passwordHint")}>
          <PasswordInput name="password" autoComplete="new-password" minLength={8} required />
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
