import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LANG_COOKIE, asLang, isLang, makeT } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { catalogVersion } from "@/lib/i18n/dict";
import { CopyButton } from "@/components/copy-button";
import { appOrigin } from "@/lib/url";
import { fmtDate, rupees } from "@/lib/format";
import { AppIcon } from "@/components/icons";
import { MyPgShell, type MyPgSection } from "@/components/mypg-shell";

/**
 * The My PG link of someone who already lives here and has filled the form, before the manager has added them. It is the same My PG screen
 * (tiles, header), but Pay, Receipts, Problem and Move out are grey: they open, and say why they cannot be used yet. Once the owner adds
 * them, this same link opens their real page.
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
  const first = jr.name.split(" ")[0];
  const ic = (n: Parameters<typeof AppIcon>[0]["name"]) => (
    <AppIcon name={n} className="h-7 w-7" />
  );
  const why = rejected
    ? t("msNotConfirmed", { phone: jr.owner.phone ?? "-" })
    : t("msWaitingSub");
  const locked = (
    id: string,
    title: string,
    icon: Parameters<typeof AppIcon>[0]["name"],
  ): MyPgSection => ({
    id,
    title,
    status: t("msLockedSub"),
    icon: ic(icon),
    locked: true,
    body: (
      <div
        className="card space-y-2 p-4 opacity-70 grayscale"
        data-testid={`locked-${id}`}
      >
        <p className="font-bold text-brand-900">
          {rejected
            ? t("msNotConfirmed", { phone: jr.owner.phone ?? "-" })
            : t("msWaiting")}
        </p>
        <p className="text-sm text-muted">{t("msLockedWhy")}</p>
        {!rejected && <p className="text-sm text-muted">{why}</p>}
      </div>
    ),
  });
  const sections: MyPgSection[] = [
    {
      id: "profile",
      title: t("tileProfile"),
      status: t("tileProfileSub"),
      icon: ic("user"),
      body: (
        <div className="space-y-4">
          <section className="card space-y-2 p-4" data-testid="pending-what">
            <h2 className="font-bold text-brand-900">{t("joinMypgTitle")}</h2>
            <p className="text-sm text-brand-900">{t("msWhatIs", { pg })}</p>
            <p className="text-sm text-muted">{t("msWhatIsKeep")}</p>
          </section>
          <section
            className="card space-y-1 p-4 text-sm text-brand-900"
            data-testid="pending-told"
          >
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
        </div>
      ),
    },
    locked("pay", t("tilePay"), "wallet"),
    locked("receipts", t("tileReceipts"), "receipt"),
    locked("problem", t("tileProblem"), "alertchat"),
    locked("leave", t("tileLeave"), "door"),
  ];
  return (
    <I18nProvider lang={lang} version={catalogVersion(lang)}>
      <div data-testid="pending-stay">
        <MyPgShell
          token={token}
          sections={sections}
          backLabel={t("tileBack")}
          header={
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-base font-bold text-white">
                {first.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-brand-900">
                  {t("hdrHi", { name: first })}
                </h1>
                <p className="truncate text-xs text-muted">{pg}</p>
              </div>
            </div>
          }
          top={
            <div className="space-y-4">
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
              <section
                className="card space-y-3 p-4"
                data-testid="pending-link"
              >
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
            </div>
          }
        />
      </div>
    </I18nProvider>
  );
}
