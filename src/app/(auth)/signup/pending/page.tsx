import Link from "next/link";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Account created", robots: { index: false, follow: false } };

/** Where a new sign-up lands: the account waits for approval, so nobody is signed in yet. */
export default async function SignupPendingPage() {
  const { t } = await getT();
  return (
    <div data-testid="signup-pending">
      <h1 className="text-2xl font-bold text-brand-900">{t("signupWaitTitle")}</h1>
      <p className="mt-3 text-base">{t("signupWaitBody")}</p>
      <Link href="/login" className="btn-secondary mt-6 w-full justify-center">
        {t("login")}
      </Link>
    </div>
  );
}
