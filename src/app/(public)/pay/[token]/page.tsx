import { ReceiptDownload } from "@/components/receipt-download";
import { waBillNumber } from "@/lib/whatsapp";
import { tenantCodeText } from "@/lib/ids";
import { notFound } from "next/navigation";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { paymentRef } from "@/lib/ids";
import { summarizeLedger } from "@/lib/billing";
import { syncRentCharges } from "@/lib/ledger";
import { toDateInput, today, addDays } from "@/lib/dates";
import { fmtDate, fmtPeriod, methodText, rupees, whatsappNumber } from "@/lib/format";
import { parseElectricityDescription } from "@/lib/electricity";
import { openChargeStates } from "@/lib/charge-pay";
import { taggedRupees } from "@/lib/paycode";
import { qrDataUrl } from "@/lib/qr";
import { isIos, upiAppLinks, upiLink } from "@/lib/upi";
import { claimPayment } from "@/app/actions/paylink";
import { tenantConfirmMaintenance, setTenantMaintenancePreference } from "@/app/actions/complaints";
import { requestDeposit, requestLeave, submitTenantComplaint } from "@/app/actions/mypg";
import { ComplaintMedia } from "@/components/complaint-media";
import { AudioNote } from "@/components/audio-note";
import { ActionForm } from "@/components/action-form";
import { Card, Field } from "@/components/ui";
import type { Metadata } from "next";
import { AutoRefresh } from "@/components/auto-refresh";
import { CopyButton } from "@/components/copy-button";
import { PayOnlineButton } from "@/components/pay-online-button";
import { LANG_COOKIE, asLang, isLang, makeT, type MsgKey } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { AppIcon, WhatsAppIcon } from "@/components/icons";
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
      code: true,
      ownerId: true,
      name: true,
      status: true,
      moveOutDate: true,
      language: true,
      phone: true,
      monthlyRent: true,
      deposit: true,
      moveInDate: true,
      bed: { select: { label: true, room: { select: { number: true } } } },
      owner: { select: { upiId: true, businessName: true, name: true, phone: true, language: true, paymentMode: true, razorpayEnabled: true, cashfreeEnabled: true, payConfirm: true, houseRules: true } },
      property: { select: { name: true } },
    },
  });
  if (!tenant) notFound();
  await syncRentCharges(tenant.ownerId, tenant.id);
  const [ledger, claim, leave, depositAsked, receipts, maintenanceTickets] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenant.id }, select: { charges: true, payments: { select: { amount: true, chargeId: true } } } }),
    db.paymentClaim.findFirst({ where: { tenantId: tenant.id, status: "PENDING" }, orderBy: { createdAt: "desc" } }),
    db.tenantRequest.findFirst({ where: { tenantId: tenant.id, kind: "NOTICE", status: "PENDING" } }),
    db.tenantRequest.findFirst({ where: { tenantId: tenant.id, kind: "DEPOSIT", status: "PENDING" } }),
    db.payment.findMany({ where: { tenantId: tenant.id }, orderBy: { paidOn: "desc" }, take: 12 }),
    db.complaint.findMany({
      where: { tenantId: tenant.id },
      select: { id: true, title: true, details: true, status: true, createdAt: true, scheduledAt: true, assignedVendorName: true, completionNote: true, notificationPreference: true, audioMime: true, verifiedAt: true,
        updates: { where: { tenantVisible: true }, orderBy: { createdAt: "desc" }, take: 12, select: { id: true, message: true, status: true, createdAt: true } } },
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
  // A payment recorded in the last 15 minutes: the tenant has just paid, show it and the receipt at once.
  const justPaid = receipts.find((p) => p.amount > 0 && Date.now() - p.createdAt.getTime() < 15 * 60_000) ?? null;
  const rzp = (o.paymentMode === "RAZORPAY" && o.razorpayEnabled) || (o.paymentMode === "CASHFREE" && o.cashfreeEnabled);
  // Verified online payment replaces direct UPI completely: no unverifiable path when Razorpay is on.
  const upiId = !rzp && o.paymentMode === "UPI" ? o.upiId : null;
  const bankMode = o.payConfirm === "BANK";
  const waNum = waBillNumber();
  const ios = isIos((await headers()).get("user-agent"));
  const claimsByCharge = new Map<string, NonNullable<typeof claim>>();
  for (const cl of await db.paymentClaim.findMany({ where: { tenantId: tenant.id, status: "PENDING" } })) if (cl.chargeId) claimsByCharge.set(cl.chargeId, cl);
  const pays = await Promise.all(
    open.map(async (c) => {
      const note = `${c.ref} ${first}`.slice(0, 50);
      const link = upiId ? upiLink({ upiId, name: payee, amount: String(c.open), note }) : "";
      return { c, link, apps: upiId ? upiAppLinks({ upiId, name: payee, amount: String(c.open), note }) : [], qr: link ? await qrDataUrl(link, 320) : "", claim: claimsByCharge.get(c.id) ?? (claim && !claim.chargeId ? claim : null) };
    }),
  );
  const label = (c: { type: string; period: string | null; description: string }) => {
    const e = parseElectricityDescription(c.description);
    if (e) return t("elecChargeLabel", { month: fmtPeriod(e.period, lang), room: e.room, days: e.days, total: e.total });
    if (c.type === "RENT" && c.period) return t("rentForMonth", { month: fmtPeriod(c.period, lang) });
    if (c.type === "DEPOSIT") return t("charge_DEPOSIT");
    return c.description;
  };


  // One tile per flow. A yellow dot says "look here": something to do (needs) or something new since they last opened it (stamp).
  const rcOk = receipts.filter((p) => p.amount > 0 && p.reconciledAt);
  const rcStamp = rcOk.reduce((m, p) => Math.max(m, (p.reconciledAt ?? p.createdAt).getTime()), 0);
  const ticketAsk = maintenanceTickets.some((x) => x.status === "COMPLETED" && x.verifiedAt);
  const ticketStamp = maintenanceTickets.reduce((m, x) => Math.max(m, ...x.updates.map((u) => u.createdAt.getTime())), 0);
  const openTickets = maintenanceTickets.filter((x) => x.status !== "RESOLVED").length;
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
          {open.length > 1 && <p className="px-1 text-sm text-muted">{t("mpPaySeparately")}</p>}
          {pays.map(({ c, link, apps, qr, claim: cl }) => (
          <Card key={c.id}>
            <div data-testid="due-card" data-ref={c.ref} data-open={c.open}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-brand-700" data-testid="due-ref">{c.ref}</p>
                  <p className="text-base font-semibold text-brand-900">{label(c)}</p>
                  <p className="text-xs text-muted">{t("mpDueOn", { date: fmtDate(c.dueDate, lang) })}{c.paid > 0 ? ` · ${t("mpPaidSoFar", { amt: rupees(c.paid) })}` : ""}</p>
                </div>
                <p className="text-2xl font-bold text-brand-900">{rupees(c.open)}</p>
              </div>
              {cl && !bankMode ? (
                <p className="mt-3 rounded-xl bg-marigold-100 px-4 py-3 text-sm text-marigold-700">{t("mpWaiting", { amt: rupees(c.open), date: fmtDate(cl.createdAt, lang), pg: payee })}</p>
              ) : rzp ? (
                <div className="mt-3">
                  <PayOnlineButton token={token} chargeId={c.id} amount={rupees(c.open)} />
                  <p className="mt-2 text-xs text-muted">{t("mpRzpAuto")}</p>
                </div>
              ) : upiId ? (
                <div className="text-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt={t("qrAlt")} className="mx-auto mt-3 h-44 w-44" />
                  <p className="text-xs text-muted">{t("payScan")} · {upiId}</p>
                  {/* Some UPI apps refuse a payment link ("limit exceeded", "cannot pay") that a scanned QR or a typed UPI ID goes through. */}
                  <div className="mt-3 rounded-xl border border-line p-3 text-left" data-testid="upi-help">
                    <p className="text-sm font-semibold text-brand-900">{t("mpTrouble")}</p>
                    <p className="mt-1 text-xs text-muted">{t("mpTroubleBody", { amt: rupees(c.open) })}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={qr} download={`neravu-pay-${c.ref}.png`} className="btn-secondary btn-sm" data-testid="save-qr">{t("mpSaveQr")}</a>
                      <CopyButton text={upiId} label={t("mpCopyId")} />
                      <CopyButton text={String(c.open)} label={t("mpCopyAmt")} />
                    </div>
                  </div>
                  {ios ? (
                    // On an iPhone, upi:// is claimed by WhatsApp and others, so each UPI app has its own button.
                    <div className="mt-4" data-testid="upi-apps">
                      <p className="mb-2 text-sm font-semibold text-brand-900">{t("mpPickApp")}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {apps.map((a) => (
                          <a key={a.key} href={a.href} className="btn-secondary justify-center" data-testid={`app-${a.key}`}>
                            {a.name}
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <a href={link} className="btn-secondary mt-4 w-full justify-center">
                      {t("payWithUpi")}
                    </a>
                  )}
                  <p className="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-left text-sm font-semibold text-brand-700" data-testid="send-screenshot">
                    📷 {waNum ? t("mpSendShot", { num: waNum }) : t("mpSendShotNoNum")}
                    <span className="mt-2 block rounded-lg bg-white px-3 py-2 text-marigold-700" data-testid="utr-note">
                      ⚠ {t("mpUtrVisible")}
                    </span>
                    <span className="mt-2 block rounded-lg bg-white px-3 py-2 text-xs font-normal text-muted" data-testid="other-phone">
                      {t("mpWriteRef", { ref: c.ref, code: tenantCodeText(tenant.code) })}
                    </span>
                    {waNum && (
                      <a className="btn-wa btn-sm mt-2 w-full justify-center" href={`https://wa.me/${waNum.replace(/\D/g, "")}?text=${encodeURIComponent(t("mpShotMsg", { name: first }))}`} target="_blank" rel="noreferrer">
                        <WhatsAppIcon className="h-4 w-4" /> {t("mpOpenWa")}
                      </a>
                    )}
                  </p>
                  <div className="mt-4 border-t border-line pt-4 text-left">
                    {bankMode ? (
                      <p className="text-sm text-brand-700">{t("mpBankAuto")}</p>
                    ) : (
                      <ActionForm action={claimPayment.bind(null, token, c.id)} submitLabel={t("payIPaid")} submitClassName="btn-secondary w-full justify-center" className="space-y-2">
                        <Field label={t("mpUtr")} hint={t("mpUtrHint")}>
                          <input name="utr" className="input" inputMode="numeric" maxLength={30} />
                        </Field>
                      </ActionForm>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted">{t("payDirect", { pg: payee })}</p>
              )}
            </div>
          </Card>
        ))}
        </div>
      ),
    },
    {
      id: "receipts",
      title: t("tileReceipts"),
      status: rcOk.length ? t("tileRcCount", { n: rcOk.length }) : t("tileNoneYet"),
      icon: ic("receipt"),
      stamp: rcStamp,
      body: (
        <div className="space-y-4">
          {receipts.length > 0 ? (
                      <Card>
            <ul className="divide-y divide-line text-sm">
              {receipts.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {fmtDate(p.paidOn, lang)} · {methodText(t, p.method)}
                    <span className="block text-xs text-muted">{paymentRef(p.id)}{p.reference ? ` · ${p.reference}` : ""}</span>
                  </span>
                  <span className="text-right">
                    <span className={`block font-semibold ${p.amount < 0 ? "text-red-700" : "text-brand-700"}`}>{rupees(p.amount)}</span>
                    {p.amount > 0 && !p.reconciledAt && <span className="block text-xs text-muted" data-testid="receipt-waiting">{t("rcWaiting")}</span>}
                    {p.amount > 0 && p.reconciledAt && (
                      <a href={`/pay/${token}/receipt/${p.id}`} target="_blank" rel="noreferrer" className="text-xs text-brand-600 underline" data-testid="receipt-link">
                        {t("mpReceiptOpen")}
                      </a>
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
                  {ticket.audioMime && <audio src={"/pay/" + token + "/complaints/" + ticket.id + "/audio"} controls preload="none" className="mt-2 max-w-full" />}
                  <p className="mt-1 text-xs text-muted">{t("mtReported", { date: fmtDate(ticket.createdAt, lang) })}{ticket.scheduledAt ? " · " + t("cmpVisit", { date: fmtDate(ticket.scheduledAt, lang) }) : ""}{ticket.assignedVendorName ? " · " + ticket.assignedVendorName : ""}</p>
                  {ticket.updates.filter(update => ticket.notificationPreference === "ALL_UPDATES" || ["COMPLETED", "RESOLVED"].includes(update.status ?? "")).length > 0 && <div className="mt-3 space-y-2 border-l-2 border-brand-200 pl-3">
                    {ticket.updates.filter(update => ticket.notificationPreference === "ALL_UPDATES" || ["COMPLETED", "RESOLVED"].includes(update.status ?? "")).map(update => <div key={update.id}>
                      <p className="text-sm">{update.message}</p>
                      <p className="text-xs text-muted">{update.status ? t(`cmp_${update.status}` as MsgKey) : t("mtUpdateWord")} · {fmtDate(update.createdAt, lang)}</p>
                    </div>)}
                  </div>}
                  {ticket.status === "COMPLETED" && ticket.verifiedAt && <div className="mt-3 rounded-lg bg-brand-50 p-3">
                    <p className="text-sm font-semibold">{t("mtWorkDone")}</p>
                    {ticket.completionNote && <p className="mt-1 text-sm">{ticket.completionNote}</p>}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <form action={tenantConfirmMaintenance.bind(null, token, ticket.id, true)}><button className="btn-primary btn-sm" type="submit">{t("mtYesFixed")}</button></form>
                      <form action={tenantConfirmMaintenance.bind(null, token, ticket.id, false)}><button className="btn-secondary btn-sm" type="submit">{t("mtStillNot")}</button></form>
                    </div>
                  </div>}
                  {ticket.status === "RESOLVED" && <p className="mt-2 text-sm font-semibold text-brand-700">{t("mtResolvedThanks")}</p>}
                  <form action={setTenantMaintenancePreference.bind(null, token, ticket.id, ticket.notificationPreference === "ALL_UPDATES" ? "RESOLUTION_ONLY" : "ALL_UPDATES")} className="mt-2">
                    <button type="submit" className="text-xs text-brand-700 underline">{ticket.notificationPreference === "ALL_UPDATES" ? t("mtOnlyFinal") : t("mtAllUpdates")}</button>
                  </form>
                </div>
              ))}
            </div>
          </Card>
              )}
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
                  <input name="date" type="date" className="input" required min={toDateInput(asOf)} defaultValue={toDateInput(addDays(asOf, 30))} />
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
          {o.houseRules && <p className="mt-3 text-sm whitespace-pre-line text-muted">{o.houseRules}</p>}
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
    <I18nProvider lang={lang}>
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
            {justPaid && (
          <Card>
            <div data-testid="just-paid">
              <p className="text-base font-semibold text-brand-700">✓ {t("mpJustPaid", { amt: rupees(justPaid.amount), name: first })}</p>
              {justPaid.reconciledAt ? (
                <>
                  <a href={`/pay/${token}/receipt/${justPaid.id}`} target="_blank" rel="noreferrer" className="btn-primary mt-3 w-full justify-center" data-testid="open-receipt">
                    {t("mpReceiptOpen")}
                  </a>
                  <ReceiptDownload className="mt-3" href={`/pay/${token}/receipt/${justPaid.id}/pdf`} defaultName={paymentRef(justPaid.id)} />
                </>
              ) : (
                <p className="mt-2 text-sm text-muted" data-testid="receipt-waiting">{t("rcTenantWaiting")}</p>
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
