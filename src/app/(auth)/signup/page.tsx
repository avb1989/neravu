import Link from "next/link";
import { redirect } from "next/navigation";
import { currentActor } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { startSignup } from "@/app/actions/auth";
import { emailEnabled } from "@/lib/email";
import { getT } from "@/lib/i18n/server";
import { db } from "@/lib/db";
import { cleanReferralCode } from "@/lib/billing-rules";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ref = cleanReferralCode((await searchParams).ref);
  if (!ref) return { title: "Create account" };
  // What shows when the link is shared on WhatsApp: it says what the link is, not just "Create account".
  const who = await inviter(ref);
  if (!who) return { title: "Create account" };
  const title = `${who} invited you to Neravu`;
  const description = "Run your PG from your phone. First 3 months free. Rent, repairs, staff, bills, beds and tenants: every job looked after.";
  return { title, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary", title, description } };
}

/** The first name of the owner whose link this is, or null. */
async function inviter(code: string): Promise<string | null> {
  const o = await db.owner.findUnique({ where: { referralCode: code }, select: { name: true, approvalStatus: true, blockedAt: true } });
  if (!o || o.approvalStatus !== "APPROVED" || o.blockedAt) return null;
  return o.name.trim().split(/\s+/)[0]?.slice(0, 30) || null;
}

/** Sign-up, step 1 of 3: only the mobile number and the email. */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ref = cleanReferralCode((await searchParams).ref);
  if (await currentActor()) redirect("/dashboard");
  const { t } = await getT();
  const mail = emailEnabled();
  // Someone who opened a friend's link is told so, and what they get, before anything is asked of them.
  const who = ref ? await inviter(ref) : null;
  return (
    <>
      {who && (
        <div className="mb-6 rounded-2xl border border-brand-200 bg-brand-50 p-4" data-testid="invite-card">
          <p className="text-lg font-bold text-brand-900" data-testid="invite-title">{t("invTitle", { name: who })}</p>
          <p className="mt-0.5 text-sm font-semibold text-brand-700">{t("invLine")}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-brand-900">
            {(["invPoint1", "invPoint2", "invPoint3"] as const).map((k) => (
              <li key={k} className="flex gap-2">
                <span aria-hidden className="mt-0.5 font-bold text-green-700">✓</span>
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{t("invNext")}</p>
        </div>
      )}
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
