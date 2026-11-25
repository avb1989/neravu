import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LANG_COOKIE, asLang, isLang, makeT } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { catalogVersion } from "@/lib/i18n/dict";
import { CopyButton } from "@/components/copy-button";
import { appOrigin } from "@/lib/url";
import { fmtDate, rupees } from "@/lib/format";

/**
 * The My PG link of someone who already lives here and has filled the form, before the manager has added them. It says what the link is for, shows
 * the link to keep, and what they told us. Once the owner adds them, this same link opens their real page.
 */
export async function PendingStayPage({ token }: { token: string }) {
  const jr = await db.joinRequest.findUnique({
    where: { payToken: token },
    select: {
      name: true,
      status: true,
      language: true,
      moveInDate: true,
      claimedRent: true,
      claimedDeposit: true,
      property: { select: { name: true } },
      owner: {
        select: { name: true, businessName: true, phone: true, language: true },
      },
    },
  });
  if (!jr) notFound();
  const picked = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(picked)
    ? picked
    : asLang(jr.language ?? jr.owner.language);
  const t = makeT(lang);
  const pg = jr.property.name || jr.owner.businessName || jr.owner.name;
  const url = `${await appOrigin()}/pay/${token}`;
  const rejected = jr.status === "REJECTED";
  return (
    <I18nProvider lang={lang} version={catalogVersion(lang)}>
      <main
        className="mx-auto max-w-md space-y-4 p-4"
        data-testid="pending-stay"
      >
        <div className="rounded-2xl bg-brand-50 p-4">
          <h1 className="text-xl font-black text-brand-900">
            {t("msWaitTitle", { name: jr.name.split(" ")[0] })} ✓
          </h1>
          <p className="mt-1 text-sm text-brand-900">{t("msWaitSub")}</p>
        </div>
        <section className="card space-y-2 p-4" data-testid="pending-what">
          <h2 className="font-bold text-brand-900">{t("joinMypgTitle")}</h2>
          <p className="text-sm text-brand-900">{t("msWhatIs", { pg })}</p>
          <p className="text-sm text-muted">{t("msWhatIsKeep")}</p>
        </section>
        <section className="card space-y-3 p-4" data-testid="pending-link">
          <p className="text-sm font-semibold text-brand-900">
            {t("msKeepLink", { pg })}
          </p>
          <p
            className="break-all rounded-xl border-2 border-brand-600 bg-brand-50 p-3 text-sm"
            data-testid="pending-url"
          >
            {url}
          </p>
          <CopyButton text={url} />
        </section>
        {rejected ? (
          <p className="rounded-xl bg-marigold-100 p-3 text-sm font-semibold text-marigold-700">
            {t("msNotConfirmed", { phone: jr.owner.phone ?? "-" })}
          </p>
        ) : (
          <section
            className="rounded-xl bg-marigold-100 p-3 text-marigold-700"
            data-testid="pending-wait"
          >
            <p className="font-bold">{t("msWaiting")}</p>
            <p className="mt-1 text-sm">{t("msWaitingSub")}</p>
          </section>
        )}
        <section className="card space-y-1 p-4 text-sm text-brand-900">
          <p className="font-bold">{t("msYouTold")}</p>
          {jr.moveInDate && (
            <p>
              {t("joinSinceLabel")}: <b>{fmtDate(jr.moveInDate, lang)}</b>
            </p>
          )}
          {jr.claimedRent != null && (
            <p>
              {t("joinRentLabel")}: <b>{rupees(jr.claimedRent)}</b>
            </p>
          )}
          {jr.claimedDeposit != null && (
            <p>
              {t("joinDepositLabel")}: <b>{rupees(jr.claimedDeposit)}</b>
            </p>
          )}
        </section>
      </main>
    </I18nProvider>
  );
}
