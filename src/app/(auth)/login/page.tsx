import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { login, logout } from "@/app/actions/auth";
import { currentActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { emailEnabled } from "@/lib/email";

export const metadata = { title: "Log in" };

/** One sign-in for owners and caretakers: mobile, name and password, all required. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const { reset } = await searchParams;
  const { t } = await getT();
  // Already signed in (often the owner, on a phone the caretaker is now using): say so and offer to switch,
  // instead of silently showing someone else's dashboard.
  const me = await currentActor();
  if (me) {
    const who = me.role === "OWNER" ? me.owner.name : (me.staff?.name ?? me.owner.name);
    return (
      <div data-testid="already-signed-in">
        <h1 className="text-2xl font-bold text-brand-900">{t("loginAlready", { name: who })}</h1>
        <p className="mt-1 mb-6 text-sm text-muted">{me.role === "OWNER" ? t("loginAsOwner") : t("loginAsStaff")}</p>
        <div className="space-y-3">
          <Link href="/dashboard" className="btn-primary w-full">
            {t("loginContinue")}
          </Link>
          <form action={logout}>
            <button type="submit" className="btn-secondary w-full" data-testid="switch-user">
              {t("loginSwitch")}
            </button>
          </form>
        </div>
      </div>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-bold text-brand-900">{t("welcomeBack")}</h1>
      <p className="mt-1 mb-6 text-sm text-muted">{t("loginSub")}</p>
      {reset && (
        <p role="status" className="mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
          {t("resetDone")}
        </p>
      )}
      <ActionForm action={login} submitLabel={t("login")} submitClassName="btn-primary w-full">
        <Field label={t("loginMobile")}>
          <input className="input" name="phone" type="tel" inputMode="numeric" autoComplete="username" required />
        </Field>
        <Field label={t("loginName")} hint={t("loginNameHint")}>
          <input className="input" name="name" autoComplete="name" autoCapitalize="words" required minLength={2} />
        </Field>
        <Field label={t("password")}>
          <PasswordInput name="password" autoComplete="current-password" required />
        </Field>
      </ActionForm>
      <p className="mt-4 rounded-lg bg-canvas px-3 py-2 text-sm text-muted">{t("loginStaffNote")}</p>
      {/* Shown only when reset emails can actually be sent. */}
      {emailEnabled() && (
        <p className="mt-3 text-sm">
          <Link href="/forgot-password" className="font-medium text-brand-600 hover:underline">
            {t("forgotLink")}
          </Link>
        </p>
      )}
      <p className="mt-6 text-sm text-muted">
        {t("newHere")}{" "}
        <Link href="/signup" className="font-medium text-brand-600 hover:underline">
          {t("createOwner")}
        </Link>
      </p>
    </>
  );
}
