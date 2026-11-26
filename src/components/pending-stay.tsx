import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { LANG_COOKIE, asLang, isLang, makeT, type MsgKey } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { catalogVersion } from "@/lib/i18n/dict";
import { CopyButton } from "@/components/copy-button";
import { appOrigin } from "@/lib/url";
import { fmtDate, rupees, whatsappNumber } from "@/lib/format";
import { AppIcon, WhatsAppIcon } from "@/components/icons";
import { MyPgShell, type MyPgSection } from "@/components/mypg-shell";
import { Card, Field } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { ComplaintMedia } from "@/components/complaint-media";
import { AudioNote } from "@/components/audio-note";
import { MinDateInput } from "@/components/min-date-input";
import { AgreementDoc } from "@/components/agreement-doc";
import { requestLeave, submitTenantComplaint } from "@/app/actions/mypg";
import { announcementText } from "@/lib/announce-server";
import type { Announcement } from "@/lib/announce";
import { earliestMoveOut } from "@/lib/notice";
import { localeFor } from "@/lib/i18n";
import { toDateInput, today } from "@/lib/dates";

/**
 * The My PG link of someone who already lives here and has filled the form, before the manager has added them. It is the same My PG screen, with
 * everything open except Pay and Receipts (grey: they open and say why). Once the owner adds them, this same link opens their real page.
 */
export async function PendingStayPage({ token }: { token: string }) {
  const jr = await db.joinRequest.findUnique({
    where: { payToken: token },
    select: {
      id: true,
      name: true,
      phone: true,
      status: true,
      language: true,
      idType: true,
      idNumber: true,
      bedId: true,
      propertyId: true,
      ownerId: true,
      moveInDate: true,
      claimedRent: true,
      claimedDeposit: true,
      leaveDate: true,
      property: { select: { name: true, address: true, city: true } },
      owner: {
        select: {
          name: true,
          businessName: true,
          phone: true,
          language: true,
          noticeDays: true,
          houseRules: true,
        },
      },
    },
  });
  if (!jr) notFound();
  const picked = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(picked)
    ? picked
    : asLang(jr.language ?? jr.owner.language);
  const t = makeT(lang);
  const o = jr.owner;
  const pg = jr.property.name || o.businessName || o.name;
  const url = `${await appOrigin()}/pay/${token}`;
  const rejected = jr.status === "REJECTED";
  const first = jr.name.split(" ")[0];
  const bed = jr.bedId
    ? await db.bed.findUnique({
        where: { id: jr.bedId },
        select: { label: true, room: { select: { number: true } } },
      })
    : null;
  const notices = await db.notice.findMany({
    where: {
      ownerId: jr.ownerId,
      createdAt: { gte: new Date(Date.now() - 60 * 86_400_000) },
      OR: [{ propertyId: null }, { propertyId: jr.propertyId }],
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const myProblems = await db.complaint.findMany({
    where: { joinRequestId: jr.id },
    select: { id: true, title: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  const earliestLeave = earliestMoveOut(o.noticeDays, today());
  const ic = (n: Parameters<typeof AppIcon>[0]["name"]) => (
    <AppIcon name={n} className="h-7 w-7" />
  );
  const lockedBody = (id: string) => (
    <div
      className="card space-y-2 p-4 opacity-70 grayscale"
      data-testid={`locked-${id}`}
    >
      <p className="font-bold text-brand-900">
        {rejected
          ? t("msNotConfirmed", { phone: o.phone ?? "-" })
          : t("msWaiting")}
      </p>
      <p className="text-sm text-muted">{t("msLockedWhy")}</p>
      {!rejected && <p className="text-sm text-muted">{t("msWaitingSub")}</p>}
    </div>
  );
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
    body: lockedBody(id),
  });
  // When the request was turned down, only reaching the manager stays open.
  const gate = (
    id: string,
    title: string,
    icon: Parameters<typeof AppIcon>[0]["name"],
    status: string,
    body: React.ReactNode,
  ): MyPgSection =>
    rejected
      ? locked(id, title, icon)
      : { id, title, status, icon: ic(icon), body };
  const agreementTenant = {
    name: jr.name,
    phone: jr.phone,
    idType: jr.idType,
    idNumber: jr.idNumber,
    moveInDate: jr.moveInDate ?? new Date(),
    monthlyRent: jr.claimedRent ?? 0,
    rentDueDay: Math.min((jr.moveInDate ?? new Date()).getUTCDate(), 28),
    deposit: jr.claimedDeposit ?? 0,
    property: jr.property,
    bed,
  };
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
    gate(
      "agreement",
      t("tileAgreement"),
      "file",
      t("tileAgreementSub", { n: o.noticeDays }),
      <div className="space-y-3" data-testid="agreement-tile">
        <p className="text-sm text-muted">{t("tileAgreementNote")}</p>
        <AgreementDoc
          lang={lang}
          ownerName={o.name}
          business={o.businessName ?? jr.property.name}
          noticeDays={o.noticeDays}
          tenant={agreementTenant}
        />
        <a
          href={`/pay/${token}/agreement`}
          target="_blank"
          rel="noreferrer"
          className="btn-secondary w-full justify-center"
          data-testid="agreement-print"
        >
          {t("tileAgreementPrint")}
        </a>
      </div>,
    ),
    locked("receipts", t("tileReceipts"), "receipt"),
    gate(
      "problem",
      t("tileProblem"),
      "alertchat",
      t("tileProblemSub"),
      <div className="space-y-4">
        {myProblems.length > 0 && (
          <Card>
            <ul className="divide-y divide-line" data-testid="my-problems">
              {myProblems.map((x) => (
                <li
                  key={x.id}
                  className="flex items-start justify-between gap-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold text-brand-900">
                      {x.title}
                    </span>
                    <span className="block text-xs text-muted">
                      {fmtDate(x.createdAt, lang)}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold">
                    {t(`cmp_${x.status}` as MsgKey)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card>
          <ActionForm
            action={submitTenantComplaint.bind(null, token)}
            submitLabel={t("mpSendProblem")}
            submitClassName="btn-secondary"
            resetOnSuccess
          >
            <Field label={t("mpWhat")}>
              <input
                name="title"
                className="input"
                required
                maxLength={200}
                placeholder={t("mpWhatPh")}
              />
            </Field>
            <Field label={t("complaintDetails")}>
              <input name="details" className="input" maxLength={1000} />
            </Field>
            <div>
              <span className="label">{t("mpPhoto")}</span>
              <ComplaintMedia />
              <div className="mt-3">
                <p className="label">{t("cmpVoiceNote")}</p>
                <AudioNote />
              </div>
            </div>
          </ActionForm>
        </Card>
      </div>,
    ),
    gate(
      "leave",
      t("tileLeave"),
      "door",
      jr.leaveDate ? t("tileAsked") : t("tileLeaveSub"),
      <Card>
        {jr.leaveDate ? (
          <p className="text-sm text-marigold-700">
            {t("mpLeaveWaiting", { date: fmtDate(jr.leaveDate, lang), pg })}
          </p>
        ) : (
          <ActionForm
            action={requestLeave.bind(null, token)}
            submitLabel={t("mpLeaveSend")}
            submitClassName="btn-secondary"
            resetOnSuccess
          >
            <Field label={t("mpLeaveDate")}>
              <MinDateInput
                name="date"
                min={toDateInput(earliestLeave)}
                defaultValue={toDateInput(earliestLeave)}
                locale={localeFor(lang)}
                prevLabel={t("prevMonth")}
                nextLabel={t("nextMonth")}
                testId="leave-date"
              />
              <p
                className="mt-1 text-xs text-muted"
                data-testid="leave-earliest"
              >
                {t("mpLeaveEarliest", {
                  date: fmtDate(earliestLeave, lang),
                  n: o.noticeDays,
                })}
              </p>
            </Field>
            <Field label={t("note")}>
              <input name="note" className="input" maxLength={300} />
            </Field>
          </ActionForm>
        )}
      </Card>,
    ),
    gate(
      "notices",
      t("tileNotices"),
      "megaphone",
      t("tileNoticesSub"),
      <div className="space-y-4">
        {o.houseRules && (
          <Card>
            <p className="text-sm font-semibold">{t("mpRulesTitle")}</p>
            <p
              className="mt-1 whitespace-pre-line text-sm text-muted"
              data-testid="house-rules"
            >
              {o.houseRules}
            </p>
          </Card>
        )}
        <Card>
          <p className="text-sm font-semibold">{t("mpNoticesTitle")}</p>
          {notices.length === 0 ? (
            <p className="mt-1 text-sm text-muted">{t("mpNoticesNone")}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line" data-testid="notice-list">
              {notices.map((n) => (
                <li key={n.id} className="py-2 text-sm">
                  <span className="block text-xs text-muted">
                    {fmtDate(n.createdAt, lang)}
                  </span>
                  {announcementText(n.kind as Announcement, lang, {
                    pg,
                    when: n.whenText ?? "",
                    note: n.note ?? "",
                  })}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>,
    ),
    {
      id: "manager",
      title: t("tileManager"),
      status: pg,
      icon: ic("phone"),
      body: (
        <Card>
          {o.phone && (
            <div className="flex flex-wrap gap-2">
              <a className="btn-secondary" href={`tel:${o.phone}`}>
                {t("call")}
              </a>
              <a
                className="btn-wa"
                target="_blank"
                rel="noreferrer"
                href={`https://wa.me/${whatsappNumber(o.phone)}`}
              >
                <WhatsAppIcon className="h-4 w-4" /> {t("whatsapp")}
              </a>
            </div>
          )}
        </Card>
      ),
    },
    {
      id: "phone",
      title: t("tilePhone"),
      status: t("tilePhoneSub"),
      icon: ic("smartphone"),
      body: (
        <Card>
          <p className="text-sm text-muted">{t("mpAddHomeBody")}</p>
          <ul className="mt-2 space-y-1 text-sm" data-testid="add-home">
            <li>📱 {t("mpAddAndroid")}</li>
            <li>🍎 {t("mpAddIphone")}</li>
          </ul>
        </Card>
      ),
    },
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
                  {t("msNotConfirmed", { phone: o.phone ?? "-" })}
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
