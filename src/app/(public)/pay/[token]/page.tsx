import { VoicePlayer } from "@/components/voice-player";
import { ReceiptDownload } from "@/components/receipt-download";
import { earliestMoveOut } from "@/lib/notice";
import { AgreementDoc } from "@/components/agreement-doc";
import { tenantCodeText } from "@/lib/ids";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { paymentRef } from "@/lib/ids";
import { summarizeLedger } from "@/lib/billing";
import { syncRentCharges } from "@/lib/ledger";
import type { Announcement } from "@/lib/announce";
import { announcementText } from "@/lib/announce-server";
import { MinDateInput } from "@/components/min-date-input";
import { localeFor } from "@/lib/i18n";
import { toDateInput, today, addDays } from "@/lib/dates";
import { fmtDate, fmtPeriod, methodText, rupees, whatsappNumber } from "@/lib/format";
import { parseElectricityDescription } from "@/lib/electricity";
import { chargeStates, openChargeStates } from "@/lib/charge-pay";
import { ViewerLink } from "@/components/photo-lightbox";
import { ScreenshotUpload } from "@/components/screenshot-upload";
import { PaymentWait } from "@/components/why-screenshot";
import { SheetButton } from "@/components/sheet";
import { genderKey } from "@/components/gender-field";
import { uploadPaymentScreenshot } from "@/app/actions/payproof";
import { CelebrateOnPaid } from "@/components/celebrate-on-paid";
import { tenantReopenRepair } from "@/app/actions/repairs";
import { ActionButton } from "@/components/today-actions";
import { requestDeposit, requestLeave, submitTenantComplaint } from "@/app/actions/mypg";
import { ComplaintMedia } from "@/components/complaint-media";
import { AudioNote } from "@/components/audio-note";
import { ActionForm } from "@/components/action-form";
import { Card, Field } from "@/components/ui";
import type { Metadata } from "next";
import { AutoRefresh } from "@/components/auto-refresh";
import { isUpiMode } from "@/lib/pay-mode";
import { payTo } from "@/lib/pay-account";
import { parseUpiQr } from "@/lib/upi";
import { qrDataUrl } from "@/lib/qr";
import { CopyButton } from "@/components/copy-button";
import { PayOnlineButton } from "@/components/pay-online-button";
import { LANG_COOKIE, asLang, isLang, makeT, type MsgKey } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { catalogVersion } from "@/lib/i18n/dict";
import { AppIcon, WhatsAppIcon } from "@/components/icons";
import { PushPrompt } from "@/components/push-prompt";
import { AlertsAsk } from "@/components/alerts-ask";
import { vapidPublicKey } from "@/lib/notify";
import { PendingStayPage } from "@/components/pending-stay";
import { MyPgShell, type MyPgSection } from "@/components/mypg-shell";

/** Each tenant's page is its own home-screen app: its own manifest (so it opens on this page) and the Neravu icon. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "My PG",
    robots: { index: false, follow: false },
    manifest: /^[a-f0-9]{32}$/.test(token) ? `/pay/${token}/manifest.webmanifest` : undefined,
    appleWebApp: { capable: true, title: "My PG", statusBarStyle: "default" },
  };
}

/** The tenant's own private page, opened from WhatsApp. No login: the link itself is the key. */
export default async function MyPgPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ online?: string }> }) {
  const { token } = await params;
  const { online } = await searchParams;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const tenant = await db.tenant.findUnique({
    where: { payToken: token },
    select: {
      id: true,
      gender: true,
      code: true,
      ownerId: true,
      propertyId: true,
      name: true,
      status: true,
      moveOutDate: true,
      language: true,
      phone: true,
      monthlyRent: true,
      deposit: true,
      moveInDate: true,
      idType: true,
      idNumber: true,
      rentDueDay: true,
      bed: { select: { label: true, room: { select: { number: true } } } },
      owner: { select: { upiId: true, businessName: true, name: true, phone: true, language: true, paymentMode: true, payQr: true, razorpayEnabled: true, payConfirm: true, houseRules: true, noticeDays: true } },
      property: { select: { name: true, address: true, city: true, upiId: true, payQr: true } },
    },
  });
  if (!tenant) return <PendingStayPage token={token} />;
  await syncRentCharges(tenant.ownerId, tenant.id);
  const inbox = await db.notification.findMany({ where: { tenantId: tenant.id, createdAt: { gte: new Date(Date.now() - 60 * 86_400_000) } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, title: true, body: true, createdAt: true } });
  const [ledger, leave, depositAsked, receipts, maintenanceTickets, notices] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenant.id }, select: { charges: true, payments: { select: { amount: true, chargeId: true } } } }),
    db.tenantRequest.findFirst({ where: { tenantId: tenant.id, kind: "NOTICE", status: "PENDING" } }),
    db.tenantRequest.findFirst({ where: { tenantId: tenant.id, kind: "DEPOSIT", status: "PENDING" } }),
    db.payment.findMany({ where: { tenantId: tenant.id }, orderBy: { paidOn: "desc" }, take: 60, include: { screenshot: { select: { id: true } } } }),
    db.complaint.findMany({
      where: { tenantId: tenant.id },
      select: { id: true, title: true, details: true, status: true, createdAt: true, scheduledAt: true, assignedVendorName: true, completionNote: true, notificationPreference: true, audioMime: true, verifiedAt: true,
        updates: { where: { tenantVisible: true }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, message: true, status: true, createdAt: true } } },
      orderBy: { createdAt: "desc" }, take: 20,
    }),
    // What the owner announced on WhatsApp in the last 60 days, for this PG or for all of them.
    db.notice.findMany({
      where: { ownerId: tenant.ownerId, createdAt: { gte: new Date(Date.now() - 60 * 86_400_000) }, OR: [{ propertyId: null }, { propertyId: tenant.propertyId }] },
      orderBy: { createdAt: "desc" }, take: 20,
    }),
  ]);
  const asOf = today();
  const s = summarizeLedger(ledger?.charges ?? [], ledger?.payments ?? [], asOf);
  // Every due is paid on its own, each with its own reference.
  const open = openChargeStates(ledger?.charges ?? [], ledger?.payments ?? [], asOf);

  // A language the visitor picked wins; otherwise the tenant's own, then the owner's.
  const picked = (await cookies()).get(LANG_COOKIE)?.value;
  const lang = isLang(picked) ? picked : asLang(tenant.language ?? tenant.owner.language);
  const t = makeT(lang);
  const o = tenant.owner;
  const payee = o.businessName ?? tenant.property.name;
  const first = tenant.name.split(" ")[0];
  const earliestLeave = earliestMoveOut(o.noticeDays, asOf);
  // A payment recorded in the last 15 minutes: the tenant has just paid, show it and the receipt at once.
  const justPaid = receipts.find((p) => p.amount > 0 && Date.now() - p.createdAt.getTime() < 15 * 60_000) ?? null;
  // A payment saved from a screenshot in the last 30 seconds: play the full-screen confirmation once.
  const fresh = receipts.find((p) => p.amount > 0 && p.screenshot && Date.now() - p.createdAt.getTime() < 30_000) ?? null;
  const rzp = o.paymentMode === "RAZORPAY" && o.razorpayEnabled;
  // Verified online payment replaces direct UPI completely: no unverifiable path when Razorpay is on.
  // The property's own UPI ID when it has one, else the owner's main one.
  const target = payTo(o, tenant.property);
  const upiId = !rzp && isUpiMode(o.paymentMode) ? target.upiId : null;
  // The owner's own QR code, when that is how they chose to be paid.
  const ownerQr = !rzp && o.paymentMode === "QR" && target.payQr ? parseUpiQr(target.payQr) : null;
  const ownerQrImage = ownerQr ? await qrDataUrl(ownerQr.text, 480) : null;
  const room = tenant.bed?.room.number ?? null;
  const pays = open.map((c) => ({ c }));
  // Every payment expected from the tenant is shown, whatever its date: the ones due now, and the ones coming up.
  const daysLate = (d: Date) => Math.max(0, Math.round((asOf.getTime() - d.getTime()) / 86_400_000));
  const upcoming = (ledger?.charges ?? []).filter((c) => c.dueDate > asOf && c.amount > 0).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
  const label = (c: { type: string; period: string | null; description: string }) => {
    const e = parseElectricityDescription(c.description);
    if (e) return t("elecChargeLabel", { month: fmtPeriod(e.period, lang), room: e.room, days: e.days, total: e.total });
    if (c.type === "RENT" && c.period) return t("rentForMonth", { month: fmtPeriod(c.period, lang) });
    if (c.type === "DEPOSIT") return t("charge_DEPOSIT");
    return c.description;
  };


  // What each payment was for, and where it stands: the tenant sees the same words everywhere.
  const chargeOf = new Map((ledger?.charges ?? []).map((c) => [c.id, c]));
  const what = (p: (typeof receipts)[number]) => {
    const c = p.chargeId ? chargeOf.get(p.chargeId) : null;
    return c ? label(c) : p.amount < 0 ? t("pxRefund") : p.forLabel ?? methodText(t, p.method);
  };
  const standing = (p: (typeof receipts)[number]) =>
    p.amount < 0 ? "" : p.reconciledAt ? t("pxConfirmed") : p.bankStatus === "MISSING" || p.bankStatus === "SHORT" ? t("pxNotFound") : t("rcWaiting");
  const txLine = (p: (typeof receipts)[number]) => (
    <li key={p.id} className="flex items-start justify-between gap-3" data-testid="tx-line">
      <span className="min-w-0 text-xs text-muted">
        {fmtDate(p.paidOn, lang)} · {methodText(t, p.method)} · <span className="font-mono">{paymentRef(p.id)}</span>{p.reference ? ` · UTR ${p.reference}` : ""}
        {standing(p) && <span className="block font-semibold text-brand-700">{standing(p)}</span>}
      </span>
      <span className="shrink-0 text-sm font-semibold text-brand-900">{rupees(p.amount)}</span>
    </li>
  );
  const byCharge = new Map<string, typeof receipts>();
  for (const p of receipts) if (p.chargeId) byCharge.set(p.chargeId, [...(byCharge.get(p.chargeId) ?? []), p]);
  const paidDues = chargeStates(ledger?.charges ?? [], ledger?.payments ?? [], asOf)
    .filter((c) => c.open <= 0 && c.paid > 0)
    .sort((x, y) => y.dueDate.getTime() - x.dueDate.getTime())
    .slice(0, 8);

  // One tile per flow. A yellow dot says "look here": something to do (needs) or something new since they last opened it (stamp).
  const rcOk = receipts.filter((p) => p.amount > 0 && p.reconciledAt);
  // The latest payment still waiting for the PG's check (not one the bank check already said is missing or short).
  const waitingPay = receipts.find((p) => p.amount > 0 && !p.reconciledAt && p.bankStatus !== "MISSING" && p.bankStatus !== "SHORT") ?? null;
  const rcStamp = rcOk.reduce((m, p) => Math.max(m, (p.reconciledAt ?? p.createdAt).getTime()), 0);
  const noticeStamp = notices.reduce((m, x) => Math.max(m, x.createdAt.getTime()), 0);
  const ticketAsk = false; // nothing is asked of the tenant: the closed repair has a "still not fixed" button instead
  const ticketStamp = maintenanceTickets.reduce((m, x) => Math.max(m, ...x.updates.map((u) => u.createdAt.getTime())), 0);
  const openTickets = maintenanceTickets.filter((x) => x.status !== "CLOSED").length;
  const ic = (n: Parameters<typeof AppIcon>[0]["name"]) => <AppIcon name={n} className="h-7 w-7" />;
  const sections: MyPgSection[] = [
    {
      id: "profile",
      title: t("tileProfile"),
      status: t("tileProfileSub"),
      icon: ic("user"),
      body: (
        <Card>
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-700 text-lg font-bold text-white">{first.slice(0, 1).toUpperCase()}</span>
            <div>
              <p className="text-base font-bold text-brand-900">{tenant.name}</p>
              <p className="font-mono text-xs text-muted">{tenantCodeText(tenant.code)}</p>
            </div>
          </div>
          <dl className="divide-y divide-line text-sm" data-testid="profile">
            {([
              [t("prPhone"), tenant.phone],
              ...(genderKey(tenant.gender) ? [[t("gender"), t(genderKey(tenant.gender)!)]] : []),
              [t("prPg"), tenant.property.name],
              ...(tenant.bed ? [[t("prRoom"), t("prRoomBed", { room: tenant.bed.room.number, bed: tenant.bed.label })]] : []),
              [t("prJoined"), fmtDate(tenant.moveInDate, lang)],
              [t("prRent"), rupees(tenant.monthlyRent)],
              [t("prDeposit"), rupees(tenant.deposit)],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted">{k}</dt>
                <dd className="text-right font-semibold text-brand-900">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-muted">{t("prNote")}</p>
        </Card>
      ),
    },
    {
      id: "pay",
      title: t("tilePay"),
      status: open.length ? t("tileDueAmt", { amt: rupees(s.outstanding) }) : t("tileAllPaid"),
      icon: ic("wallet"),
      needs: open.length > 0,
      body: (
        <div className="space-y-4">
          {open.length === 0 && <Card><p className="rounded-xl bg-brand-50 px-4 py-3 text-base font-semibold text-brand-700">{t("payAllPaid", { name: first })}</p></Card>}
          {upiId && open.length > 0 && !rzp && (
            <Card>
              <div className="text-center" data-testid="upi-id-card">
                {ownerQr && ownerQrImage && (
                  <div className="mb-4" data-testid="owner-qr">
                    <p className="text-sm font-semibold text-brand-900">{t("pxQrScan")}</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ownerQrImage} alt={t("qrAlt")} className="mx-auto mt-2 h-60 w-60 rounded-xl bg-white p-2 ring-1 ring-line" />
                    {ownerQr.name && <p className="mt-1 text-sm text-ink">{ownerQr.name}</p>}
                    <a href={ownerQrImage} download="pay-qr.png" className="btn-secondary btn-sm mt-2 inline-flex" data-testid="owner-qr-save">{t("pxQrSave")}</a>
                    <p className="mt-1 text-xs text-muted">{t("pxQrSaveHint")}</p>
                  </div>
                )}
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("pxPayTo")}</p>
                <p className="mt-1 text-xl font-bold break-all text-brand-900" data-testid="owner-upi">{upiId}</p>
                <div className="mt-2 flex justify-center"><CopyButton text={upiId} label={t("mpCopyId")} /></div>
                <ol className="mt-3 space-y-2 text-left text-sm text-ink" data-testid="pay-steps">
                  {(["pxStep1", "pxStep2", "pxStep3", "pxStep4"] as const).map((k, i) => (
                    <li key={k} className="flex items-start gap-2.5">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">{i + 1}</span>
                      <span>{t(k)}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-left text-xs font-semibold text-marigold-700">{t("pxStepNote")}</p>
                <p className="mt-2 text-left text-sm font-semibold text-brand-900" data-testid="preferred-app">{t("pxPreferredApp")}</p>
              </div>
            </Card>
          )}
          {pays.map(({ c }) => (
          <Card key={c.id}>
            <div data-testid="due-card" data-ref={c.ref} data-open={c.open}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-brand-900">{label(c)}</p>
                  <p className="text-sm text-muted">{room ? t("pxRoom", { room, pg: tenant.property.name }) : tenant.property.name}</p>
                  <p className="text-xs text-muted">{t("pxRef")} <span className="font-mono font-semibold text-brand-700" data-testid="due-ref">{c.ref}</span></p>
                  <p className={`text-xs font-semibold ${daysLate(c.dueDate) > 0 ? "text-red-700" : "text-muted"}`} data-testid="due-date">
                    {daysLate(c.dueDate) > 0 ? t("pxDueSince", { date: fmtDate(c.dueDate, lang), n: daysLate(c.dueDate) }) : t("pxDueOn", { date: fmtDate(c.dueDate, lang) })}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-bold text-brand-900" data-testid="due-open">{rupees(c.open)}</p>
                  {c.paid > 0 && <p className="text-xs font-semibold text-brand-700" data-testid="due-paid-so-far">{t("pxPaidSoFar", { paid: rupees(c.paid), total: rupees(c.amount) })}</p>}
                </div>
              </div>
              {rzp ? (
                <div className="mt-3">
                  <PayOnlineButton token={token} chargeId={c.id} amount={rupees(c.open)} />
                  <p className="mt-2 text-xs text-muted">{t("mpRzpAuto")}</p>
                </div>
              ) : upiId ? (
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap gap-2"><CopyButton text={String(c.open)} label={t("mpCopyAmt")} /></div>
                  {pays.length > 2 ? (
                    // Several dues: the page stays short, one button per due opens the upload in a sheet.
                    <SheetButton label={t("pxAddShot")} title={t("pxShotFor", { amt: rupees(c.open) })} className="btn-primary w-full justify-center" testid={`add-shot-${c.ref}`}>
                      <ScreenshotUpload key={c.open} action={uploadPaymentScreenshot.bind(null, token, c.id)} amount={rupees(c.open)} />
                    </SheetButton>
                  ) : (
                    <ScreenshotUpload key={c.open} action={uploadPaymentScreenshot.bind(null, token, c.id)} amount={rupees(c.open)} />
                  )}
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">{t("payDirect", { pg: payee })}</p>
              )}
              {(byCharge.get(c.id) ?? []).length > 0 && (
                <div className="mt-3 border-t border-line pt-3" data-testid="due-tx">
                  <p className="mb-1 text-xs font-semibold text-brand-900">{t("pxTx")}</p>
                  <ul className="space-y-1">{(byCharge.get(c.id) ?? []).map(txLine)}</ul>
                </div>
              )}
            </div>
          </Card>
        ))}
          {upcoming.length > 0 && (
            <Card>
              <p className="mb-2 text-sm font-semibold text-brand-900">{t("pxUpcoming")}</p>
              <ul className="divide-y divide-line" data-testid="upcoming-dues">
                {upcoming.map((c) => (
                  <li key={c.id} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">{label(c)}</p>
                      <p className="text-xs text-muted">{t("pxDueOn", { date: fmtDate(c.dueDate, lang) })}</p>
                    </div>
                    <p className="shrink-0 font-semibold text-brand-900">{rupees(c.amount)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {paidDues.length > 0 && (
            <Card>
              <p className="mb-2 text-sm font-semibold text-brand-900">{t("pxPaidDues")}</p>
              <ul className="divide-y divide-line" data-testid="paid-dues">
                {paidDues.map((c) => (
                  <li key={c.id} className="py-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-brand-900">{label(c)} <span className="whitespace-nowrap font-mono text-xs font-normal text-muted">{c.ref}</span></span>
                      <span className="shrink-0 text-sm font-semibold text-brand-700">{rupees(c.amount)}</span>
                    </div>
                    <ul className="mt-1 space-y-1">{(byCharge.get(c.id) ?? []).map(txLine)}</ul>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      ),
    },
    ...(tenant.status !== "MOVED_OUT"
      ? [{
          id: "agreement",
          title: t("tileAgreement"),
          status: t("tileAgreementSub", { n: o.noticeDays }),
          icon: ic("file"),
          body: (
            <div className="space-y-3" data-testid="agreement-tile">
              <p className="text-sm text-muted">{t("tileAgreementNote")}</p>
              <AgreementDoc lang={lang} ownerName={o.name} business={o.businessName ?? tenant.property.name} noticeDays={o.noticeDays} tenant={tenant} />
              <a href={`/pay/${token}/agreement`} target="_blank" rel="noreferrer" className="btn-secondary w-full justify-center" data-testid="agreement-print">{t("tileAgreementPrint")}</a>
            </div>
          ),
        }]
      : []),
    {
      id: "receipts",
      title: t("tileReceipts"),
      status: rcOk.length ? t("tileRcCount", { n: rcOk.length }) : t("tileNoneYet"),
      icon: ic("receipt"),
      stamp: rcStamp,
      body: (
        <div className="space-y-4">
          {waitingPay && (
            <Card>
              <p className="text-sm font-semibold">{rupees(waitingPay.amount)} · <span className="text-amber-700">{t("rcWaiting")}</span></p>
              <PaymentWait utr={waitingPay.reference} phone={o.phone} />
            </Card>
          )}
          {receipts.length > 0 ? (
                      <Card>
            <ul className="divide-y divide-line text-sm">
              {receipts.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span>
                    <span className="block font-semibold text-brand-900" data-testid="rc-what">{what(p)}</span>
                    {fmtDate(p.paidOn, lang)} · {methodText(t, p.method)}
                    <span className="block text-xs text-muted">{p.forLabel ? `${p.forLabel} · ` : ""}{paymentRef(p.id)}{p.reference ? ` · UTR ${p.reference}` : ""}</span>
                    {p.screenshot && <ViewerLink src={`/pay/${token}/proof/${p.id}`} alt={t("pxViewShot")} label={t("pxViewShot")} className="tap text-xs text-brand-600 underline" testid="shot-link" />}
                  </span>
                  <span className="text-right">
                    <span className={`block font-semibold ${p.amount < 0 ? "text-red-700" : "text-brand-700"}`}>{rupees(p.amount)}</span>
                    {p.amount > 0 && !p.reconciledAt && <span className="block text-xs text-muted" data-testid="receipt-waiting">{standing(p)}</span>}
                    {p.amount > 0 && p.reconciledAt && (
                      <ViewerLink src={`/pay/${token}/receipt/${p.id}`} alt={t("mpReceiptOpen")} label={t("mpReceiptOpen")} className="tap text-xs text-brand-600 underline" testid="receipt-link" />
                    )}
                    {p.amount > 0 && p.reconciledAt && (
                      <a href={`/pay/${token}/receipt/${p.id}/pdf`} className="ml-2 text-xs text-brand-600 underline" data-testid="receipt-pdf-link">PDF</a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          ) : (
            <Card><p className="text-sm text-muted">{t("tileNoneYet")}</p></Card>
          )}
        </div>
      ),
    },
    ...(tenant.status !== "MOVED_OUT"
      ? [{
          id: "problem",
          title: t("tileProblem"),
          status: ticketAsk ? t("tileIsFixed") : openTickets ? t("tileRepOpen", { n: openTickets }) : t("tileProblemSub"),
          needs: ticketAsk,
          stamp: ticketStamp,
          icon: ic("alertchat"),
          body: (
            <div className="space-y-4">
              {maintenanceTickets.length > 0 && (
                  <Card>
            <div className="space-y-4">
              {maintenanceTickets.map((ticket) => (
                <div key={ticket.id} className="rounded-xl border border-line p-3" data-testid="maintenance-ticket">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{ticket.title}</p>
                    <span className="rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold">{t(`cmp_${ticket.status}` as MsgKey)}</span>
                  </div>
                  {ticket.details && <p className="mt-1 text-sm text-muted">{ticket.details}</p>}
                  {ticket.audioMime && <div className="mt-2"><VoicePlayer src={"/pay/" + token + "/complaints/" + ticket.id + "/audio"} cantPlay={t("mtAudioCantPlay")} /></div>}
                  <p className="mt-1 text-xs text-muted">{t("mtReported", { date: fmtDate(ticket.createdAt, lang) })}</p>
                  {(() => {
                    // Reported, then someone on it (with the visit day if one is set), then fixed. Nothing about who or what it cost.
                    const at = ticket.status === "CLOSED" || ticket.status === "RESOLVED" ? 2 : ticket.status === "FIXER_ASSIGNED" || ticket.status === "IN_PROGRESS" ? 1 : 0;
                    const steps = [t("mpStageReported"), t("mpStageAssigned"), t("mpStageFixed")];
                    return (
                      <div className="mt-2" data-testid="ticket-stage">
                        <ol className="flex items-center gap-1 text-xs">
                          {steps.map((label, i) => (
                            <li key={label} className={`min-w-0 flex-1 rounded-full px-2 py-1 text-center break-words ${i <= at ? "bg-brand-600 font-semibold text-white" : "bg-canvas text-muted"}`}>{label}</li>
                          ))}
                        </ol>
                        {at === 1 && ticket.scheduledAt && <p className="mt-1 text-xs font-medium text-brand-700">{t("mpStageVisit", { date: fmtDate(ticket.scheduledAt, lang) })}</p>}
                      </div>
                    );
                  })()}
                  {ticket.updates.length > 0 && <div className="mt-3 space-y-2 border-l-2 border-brand-200 pl-3">
                    {ticket.updates.map(update => <div key={update.id}>
                      <p className="text-xs text-muted">{update.status ? t(`cmp_${update.status}` as MsgKey) : t("mtUpdateWord")} · {fmtDate(update.createdAt, lang)}</p>
                    </div>)}
                  </div>}
                  {ticket.status === "CLOSED" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="closed-ticket">
                      <ActionButton action={tenantReopenRepair.bind(null, token, ticket.id)} label={t("rpStillNot")} className="btn-secondary btn-sm" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
              )}

                      <Card>
            <ActionForm action={submitTenantComplaint.bind(null, token)} submitLabel={t("mpSendProblem")} submitClassName="btn-secondary" resetOnSuccess>
              <Field label={t("mpWhat")}>
                <input name="title" className="input" required maxLength={200} placeholder={t("mpWhatPh")} />
              </Field>
              <Field label={t("complaintDetails")}>
                <input name="details" className="input" maxLength={1000} />
              </Field>
              {/* Not a <label>: it holds several buttons of its own. */}
              <div>
                <span className="label">{t("mpPhoto")}</span>
                <ComplaintMedia />
                <div className="mt-3"><p className="label">{t("cmpVoiceNote")}</p><AudioNote /></div>
              </div>
            </ActionForm>
          </Card>
            </div>
          ),
        }]
      : []),
    ...(tenant.status === "ACTIVE" || (tenant.status === "NOTICE" && tenant.moveOutDate)
      ? [{
          id: "leave",
          title: t("tileLeave"),
          status: tenant.status === "NOTICE" && tenant.moveOutDate ? t("tileLeaving", { date: fmtDate(tenant.moveOutDate, lang) }) : leave?.date ? t("tileAsked") : t("tileLeaveSub"),
          icon: ic("door"),
          body: (
            <div className="space-y-4">
              {tenant.status === "ACTIVE" && (
                          <Card>
            {leave?.date ? (
              <p className="text-sm text-marigold-700">{t("mpLeaveWaiting", { date: fmtDate(leave.date, lang), pg: payee })}</p>
            ) : (
              <ActionForm action={requestLeave.bind(null, token)} submitLabel={t("mpLeaveSend")} submitClassName="btn-secondary" resetOnSuccess>
                <Field label={t("mpLeaveDate")}>
                  <MinDateInput name="date" min={toDateInput(earliestLeave)} defaultValue={toDateInput(earliestLeave)} locale={localeFor(lang)} prevLabel={t("prevMonth")} nextLabel={t("nextMonth")} testId="leave-date" />
                  <p className="mt-1 text-xs text-muted" data-testid="leave-earliest">{t("mpLeaveEarliest", { date: fmtDate(earliestLeave, lang), n: o.noticeDays })}</p>
                </Field>
                <Field label={t("note")}>
                  <input name="note" className="input" maxLength={300} />
                </Field>
              </ActionForm>
            )}
          </Card>
              )}
              {tenant.status === "NOTICE" && tenant.moveOutDate && (
                          <Card>
            <p className="text-sm">{t("mpLeaving", { date: fmtDate(tenant.moveOutDate, lang) })}</p>
          </Card>
              )}
            </div>
          ),
        }]
      : []),
    ...(tenant.status !== "ACTIVE"
      ? [{
          id: "deposit",
          title: t("mpDepositTitle"),
          status: depositAsked ? t("tileAsked") : t("tileDepositSub"),
          icon: ic("coin"),
          body: (
                      <Card>
            {depositAsked ? (
              <p className="text-sm text-marigold-700" data-testid="deposit-asked">{t("mpDepositWaiting", { pg: payee })}</p>
            ) : (
              <ActionForm action={requestDeposit.bind(null, token)} submitLabel={t("mpDepositBtn")} submitClassName="btn-primary" />
            )}
          </Card>
          ),
        }]
      : []),
    ...(tenant.status === "ACTIVE" || tenant.status === "NOTICE"
      ? [{
          id: "notices",
          title: t("tileNotices"),
          status: noticeStamp > Date.now() - 7 * 86_400_000 ? t("tileNoticesNew", { n: notices.filter((x) => x.createdAt.getTime() > Date.now() - 7 * 86_400_000).length }) : t("tileNoticesSub"),
          icon: ic("megaphone"),
          stamp: noticeStamp,
          body: (
            <div className="space-y-4">
              {o.houseRules && (
                <Card>
                  <p className="text-sm font-semibold">{t("mpRulesTitle")}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-muted" data-testid="house-rules">{o.houseRules}</p>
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
                        <span className="block text-xs text-muted">{fmtDate(n.createdAt, lang)}</span>
                        {announcementText(n.kind as Announcement, lang, { pg: payee, when: n.whenText ?? "", note: n.note ?? "" })}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          ),
        }]
      : []),
    {
      id: "alerts",
      title: t("ntTileTitle"),
      status: t("ntTileSub"),
      icon: ic("bell"),
      body: (
        <div className="space-y-4">
          <Card>
            <PushPrompt publicKey={await vapidPublicKey()} token={token} audience="tenant" />
          </Card>
          <Card>
            <p className="font-semibold text-brand-900">{t("ntInboxTitle")}</p>
            {inbox.length === 0 ? (
              <p className="mt-1 text-sm text-muted">{t("ntInboxNone")}</p>
            ) : (
              <ul className="mt-2 divide-y divide-line" data-testid="inbox-list">
                {inbox.map((n) => (
                  <li key={n.id} className="py-2 text-sm">
                    <span className="block text-xs text-muted">{fmtDate(n.createdAt, lang)} · {n.title}</span>
                    {n.body}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ),
    },
    { id: "manager", title: t("tileManager"), status: payee, icon: ic("phone"), body:         <Card>
          {o.phone && (
            <div className="flex flex-wrap gap-2">
              <a className="btn-secondary" href={`tel:${o.phone}`}>
                {t("call")}
              </a>
              <a className="btn-wa" target="_blank" rel="noreferrer" href={`https://wa.me/${whatsappNumber(o.phone)}`}>
                <WhatsAppIcon className="h-4 w-4" /> {t("whatsapp")}
              </a>
            </div>
          )}
        </Card> },
    { id: "phone", title: t("tilePhone"), status: t("tilePhoneSub"), icon: ic("smartphone"), body:         <Card>
          <p className="text-sm text-muted">{t("mpAddHomeBody")}</p>
          <ul className="mt-2 space-y-1 text-sm" data-testid="add-home">
            <li>📱 {t("mpAddAndroid")}</li>
            <li>🍎 {t("mpAddIphone")}</li>
          </ul>
        </Card> },
  ];

  return (
    <I18nProvider lang={lang} version={catalogVersion(lang)}>
      {/* Start downloading this language's texts together with the page, not after the app code has run. */}
      <link rel="preload" href={`/i18n/${lang}?v=${catalogVersion(lang)}`} as="fetch" crossOrigin="anonymous" />
      <MyPgShell
        token={token}
        sections={sections}
        backLabel={t("tileBack")}
        header={
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-700 text-base font-bold text-white">{first.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-brand-900">{t("hdrHi", { name: first })}</h1>
              <p className="truncate text-xs text-muted">{payee} · <span className="font-mono" data-testid="my-tenant-id">{tenantCodeText(tenant.code)}</span></p>
            </div>
          </div>
        }
        top={
          <div className="space-y-4">
            <AlertsAsk publicKey={await vapidPublicKey()} token={token} audience="tenant" />
            {fresh && <CelebrateOnPaid id={fresh.id} amount={rupees(fresh.amount)} who={payee} />}
            {justPaid && (
          <Card>
            <div data-testid="just-paid">
              <p className="text-base font-semibold text-brand-700">✓ {t(justPaid.reconciledAt ? "mpJustPaid" : "pxJustRecorded", { amt: rupees(justPaid.amount), name: first })}</p>
              {justPaid.reference && <p className="mt-1 text-sm text-muted" data-testid="just-paid-utr">{what(justPaid)} · UTR {justPaid.reference}</p>}
              {justPaid.reconciledAt ? (
                <>
                  <ViewerLink src={`/pay/${token}/receipt/${justPaid.id}`} alt={t("mpReceiptOpen")} label={t("mpReceiptOpen")} className="btn-primary mt-3 w-full justify-center" testid="open-receipt" />
                  <ReceiptDownload className="mt-3" href={`/pay/${token}/receipt/${justPaid.id}/pdf`} defaultName={paymentRef(justPaid.id)} />
                </>
              ) : (
                <div data-testid="receipt-waiting"><PaymentWait utr={justPaid.reference} phone={o.phone} /></div>
              )}
            </div>
          </Card>
)}
            {!justPaid && online === "1" && (
          <Card>
            <p className="text-sm font-semibold text-brand-700" data-testid="confirming">{t("mpConfirming")}</p>
            <AutoRefresh />
          </Card>
)}
                    <Card>
          {open.length === 0 ? (
            <p className="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-base font-semibold text-brand-700">{t("payAllPaid", { name: first })}</p>
          ) : (
            <div className="text-center">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t("hdrPending")}</p>
              <p className="text-3xl font-bold tracking-tight text-brand-900">{rupees(s.outstanding)}</p>
              {s.oldestUnpaid && <p className="text-xs text-muted">{t("paySince", { date: fmtDate(s.oldestUnpaid, lang) })}</p>}
                          </div>
          )}
        </Card>
          </div>
        }
      />
    </I18nProvider>
  );
}
