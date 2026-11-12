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
import { openCharges } from "@/lib/settlement";
import { issueAmount } from "@/lib/payamount-db";
import { fmtAmount, payItems } from "@/lib/payamount";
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
import { WhatsAppIcon } from "@/components/icons";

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
      owner: { select: { upiId: true, businessName: true, name: true, phone: true, language: true, paymentMode: true, razorpayEnabled: true, cashfreeEnabled: true, payConfirm: true, houseRules: true } },
      property: { select: { name: true } },
    },
  });
  if (!tenant) notFound();
  await syncRentCharges(tenant.ownerId, tenant.id);
  const [ledger, claim, leave, depositAsked, receipts, maintenanceTickets] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenant.id }, select: { charges: true, payments: { select: { amount: true } } } }),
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
  const paid = (ledger?.payments ?? []).reduce((n, p) => n + p.amount, 0);
  const open = openCharges(ledger?.charges ?? [], paid, asOf);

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
  // The exact amount to pay: what is owed, moved by a small tag that makes it theirs alone (see payamount.ts).
  // Several months owed: the oldest month has its own amount, and so does paying everything.
  const items = upiId ? payItems(open, s.outstanding) : [];
  const issuedItems = await Promise.all(items.map(async (x) => ({ ...x, issued: await issueAmount(tenant.ownerId, tenant.id, x.rupees, x.label) })));
  const issued = issuedItems[0]?.issued ?? null;
  const exact = issued ? issued.amountPaise : null;
  const all = issuedItems.length > 1 ? issuedItems[1] : null;
  const refBase = `NV${token.slice(0, 6)}`;
  const allLink = all?.issued && upiId ? upiLink({ upiId, name: payee, amount: fmtAmount(all.issued.amountPaise), note: `Rent ${first}`, ref: `${refBase}${all.issued.amountPaise}` }) : "";
  const ios = isIos((await headers()).get("user-agent"));
  const link = upiId ? upiLink({ upiId, name: payee, amount: exact ? fmtAmount(exact) : String(s.outstanding), note: `Rent ${first}`, ref: `${refBase}${exact ?? s.outstanding * 100}` }) : "";
  const appNote = `Rent ${first}`;
  const mainApps = upiId ? upiAppLinks({ upiId, name: payee, amount: exact ? fmtAmount(exact) : String(s.outstanding), note: appNote, ref: `${refBase}${exact ?? s.outstanding * 100}` }) : [];
  const allApps = all?.issued && upiId ? upiAppLinks({ upiId, name: payee, amount: fmtAmount(all.issued.amountPaise), note: appNote, ref: `${refBase}${all.issued.amountPaise}` }) : [];
  const qr = link ? await qrDataUrl(link, 320) : "";
  const label = (c: { type: string; period: string | null; description: string }) => {
    const e = parseElectricityDescription(c.description);
    if (e) return t("elecChargeLabel", { month: fmtPeriod(e.period, lang), room: e.room, days: e.days, total: e.total });
    if (c.type === "RENT" && c.period) return t("rentForMonth", { month: fmtPeriod(c.period, lang) });
    if (c.type === "DEPOSIT") return t("charge_DEPOSIT");
    return c.description;
  };

  return (
    <I18nProvider lang={lang}>
      <div className="space-y-4">
        {justPaid ? (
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
        ) : online === "1" ? (
          <Card>
            <p className="text-sm font-semibold text-brand-700" data-testid="confirming">{t("mpConfirming")}</p>
            <AutoRefresh />
          </Card>
        ) : null}
        <Card>
          <p className="text-sm text-muted">{payee} · <span className="font-mono" data-testid="my-tenant-id">{tenantCodeText(tenant.code)}</span></p>
          <h1 className="text-lg font-semibold text-brand-900">{t("payHi", { name: first })}</h1>
          {s.outstanding <= 0 ? (
            <p className="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-base font-semibold text-brand-700">{t("payAllPaid", { name: first })}</p>
          ) : (
            <div className="mt-2 text-center">
              <p className="text-4xl font-bold tracking-tight text-brand-900">{exact ? taggedRupees(Math.floor(exact / 100), exact % 100) : rupees(s.outstanding)}</p>
              {issuedItems[0] && issuedItems[0].label !== "ALL" && <p className="text-sm font-semibold text-brand-700">{t("mpPayMonth", { month: fmtPeriod(issuedItems[0].label, lang) })}</p>}
              {s.oldestUnpaid && <p className="text-xs text-muted">{t("paySince", { date: fmtDate(s.oldestUnpaid, lang) })}</p>}
              {claim && !bankMode ? (
                <p className="mt-4 rounded-xl bg-marigold-100 px-4 py-3 text-sm text-marigold-700">{t("mpWaiting", { amt: rupees(claim.amount), date: fmtDate(claim.createdAt, lang), pg: payee })}</p>
              ) : rzp ? (
                <div className="mt-4">
                  <PayOnlineButton token={token} amount={rupees(s.outstanding)} />
                  <p className="mt-2 text-xs text-muted">{t("mpRzpAuto")}</p>
                </div>
              ) : upiId ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt={t("qrAlt")} className="mx-auto mt-4 h-52 w-52" />
                  <p className="text-xs text-muted">
                    {t("payScan")} · {upiId}
                  </p>
                  {/* Some UPI apps refuse a payment link ("limit exceeded", "cannot pay") that a scanned QR or a typed UPI ID goes through. */}
                  <div className="mt-3 rounded-xl border border-line p-3 text-left" data-testid="upi-help">
                    <p className="text-sm font-semibold text-brand-900">{t("mpTrouble")}</p>
                    <p className="mt-1 text-xs text-muted">{t("mpTroubleBody", { amt: exact ? taggedRupees(Math.floor(exact / 100), exact % 100) : rupees(s.outstanding) })}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={qr} download="neravu-pay-qr.png" className="btn-secondary btn-sm" data-testid="save-qr">{t("mpSaveQr")}</a>
                      <CopyButton text={upiId} label={t("mpCopyId")} />
                      <CopyButton text={exact ? fmtAmount(exact) : String(s.outstanding)} label={t("mpCopyAmt")} />
                    </div>
                  </div>
                  {ios ? (
                    // On an iPhone, upi:// is claimed by WhatsApp and others, so each UPI app has its own button.
                    <div className="mt-4" data-testid="upi-apps">
                      <p className="mb-2 text-sm font-semibold text-brand-900">{t("mpPickApp")}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {mainApps.map((a) => (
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
                  {all?.issued && (
                    <div className="mt-3 rounded-xl border border-line p-3 text-left" data-testid="pay-all">
                      <p className="text-sm text-muted">{t("mpPayAll")}</p>
                      <p className="text-2xl font-bold text-brand-900">{taggedRupees(Math.floor(all.issued.amountPaise / 100), all.issued.amountPaise % 100)}</p>
                      {ios ? (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {allApps.map((a) => (
                            <a key={a.key} href={a.href} className="btn-secondary justify-center">
                              {a.name}
                            </a>
                          ))}
                        </div>
                      ) : (
                        <a href={allLink} className="btn-secondary mt-2 w-full justify-center">
                          {t("mpPayAllBtn")}
                        </a>
                      )}
                    </div>
                  )}
                  {(
                    <p className="mt-3 rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700" data-testid="send-screenshot">
                      📷 {waNum ? t("mpSendShot", { num: waNum }) : t("mpSendShotNoNum")}
                      <span className="mt-2 block rounded-lg bg-white px-3 py-2 text-marigold-700" data-testid="utr-note">
                        ⚠ {t("mpUtrVisible")}
                      </span>
                      <span className="mt-2 block rounded-lg bg-white px-3 py-2 text-xs font-normal text-muted" data-testid="other-phone">
                        {t("mpOtherPhone", { code: tenantCodeText(tenant.code) })}
                      </span>
                      {waNum && (
                        <a className="btn-wa btn-sm mt-2 w-full justify-center" href={`https://wa.me/${waNum.replace(/\D/g, "")}?text=${encodeURIComponent(t("mpShotMsg", { name: first }))}`} target="_blank" rel="noreferrer">
                          <WhatsAppIcon className="h-4 w-4" /> {t("mpOpenWa")}
                        </a>
                      )}
                    </p>
                  )}
                  <div className="mt-4 border-t border-line pt-4 text-left">
                    {bankMode ? (
                      <p className="text-sm text-brand-700">{t("mpBankAuto")}</p>
                    ) : (
                      <ActionForm action={claimPayment.bind(null, token)} submitLabel={t("payIPaid")} submitClassName="btn-secondary w-full justify-center" className="space-y-2">
                        <Field label={t("mpUtr")} hint={t("mpUtrHint")}>
                          <input name="utr" className="input" inputMode="numeric" maxLength={30} />
                        </Field>
                      </ActionForm>
                    )}
                  </div>
                </>
              ) : (
                <p className="mt-3 text-sm text-muted">{t("payDirect", { pg: payee })}</p>
              )}
            </div>
          )}
        </Card>

        {open.length > 0 && (
          <Card title={t("mpOwed")}>
            <ul className="divide-y divide-line text-sm">
              {open.map((c) => (
                <li key={c.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {label(c)}
                    <span className="block text-xs text-muted">{fmtDate(c.dueDate, lang)}</span>
                  </span>
                  <span className="font-semibold">{rupees(c.open)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {receipts.length > 0 && (
          <Card title={t("mpReceipts")}>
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
        )}

        <Card title={t("mpAddHome")}>
          <p className="text-sm text-muted">{t("mpAddHomeBody")}</p>
          <ul className="mt-2 space-y-1 text-sm" data-testid="add-home">
            <li>📱 {t("mpAddAndroid")}</li>
            <li>🍎 {t("mpAddIphone")}</li>
          </ul>
        </Card>

        {maintenanceTickets.length > 0 && (
          <Card title={t("mtRequestsTitle")}>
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

        {tenant.status !== "MOVED_OUT" && (
          <Card title={t("mpProblem")}>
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
        )}

        {tenant.status === "ACTIVE" && (
          <Card title={t("mpLeave")}>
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
        {tenant.status !== "ACTIVE" && (
          <Card title={t("mpDepositTitle")}>
            {depositAsked ? (
              <p className="text-sm text-marigold-700" data-testid="deposit-asked">{t("mpDepositWaiting", { pg: payee })}</p>
            ) : (
              <ActionForm action={requestDeposit.bind(null, token)} submitLabel={t("mpDepositBtn")} submitClassName="btn-primary" />
            )}
          </Card>
        )}

        <Card title={t("mpContact")}>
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
        </Card>
      </div>
    </I18nProvider>
  );
}
