import { ScreenshotLink } from "@/components/screenshot-link";
import { tenantCodeText } from "@/lib/ids";
import Link from "next/link";
import { db } from "@/lib/db";
import { paymentRef } from "@/lib/ids";
import { requireActor } from "@/lib/auth";
import { monthRange, periodKey, today } from "@/lib/dates";
import { fmtDate, methodText, rupees } from "@/lib/format";
import { allowed } from "@/lib/permissions";
import { BankCheckForm } from "@/components/bank-check-form";
import { bankCheckRange } from "@/lib/bank-range";
import { rupeesExact } from "@/lib/format";
import { parseDateInput, toDateInput } from "@/lib/dates";
import type { MsgKey } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { MonthPicker } from "@/components/month-picker";
import { PaymentConfirm } from "@/components/payment-confirm";
import { PaymentForm } from "@/components/payment-form";
import { chargeRef } from "@/lib/ids";
import { chargeLabel, openChargesOfOwner } from "@/lib/charge-pay-db";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { ActionsSheet } from "@/components/actions-sheet";

export const metadata = { title: "Payments" };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; q?: string; bank?: string; wait?: string }>;
}) {
  const sp = await searchParams;
  const { owner, staff, roles } = await requireActor();
  const { t, lang } = await getT();
  const month = sp.month && monthRange(sp.month) ? sp.month : periodKey(today());
  const range = monthRange(month)!;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const num = /^\d{2,9}$/.test(q) ? Number(q) : null;
  const isOwner = !staff;
  // The bank check is also for staff whose role can do it (accountant, co-owner): they get the 3-day reminder too.
  const canBank = isOwner || allowed({ owner: false, roles }, "finance.edit");
  // "Waiting to confirm": every payment the owner still has to check, whatever the month.
  const wait = isOwner && sp.wait === "1";
  const waitingWhere = { tenant: { ownerId: owner.id }, amount: { gt: 0 }, reconciledAt: null };
  const [payments, tenants, waitingCount] = await Promise.all([
    db.payment.findMany({
      where: {
        tenant: { ownerId: owner.id },
        ...(wait ? { amount: { gt: 0 }, reconciledAt: null } : { paidOn: { gte: range.start, lt: range.end } }),
        ...(q ? { OR: [{ tenant: { name: { contains: q, mode: "insensitive" as const } } }, { reference: { contains: q, mode: "insensitive" as const } }, { forLabel: { contains: q, mode: "insensitive" as const } }, ...(num !== null ? [{ amount: num }] : [])] } : {}),
      },
      include: { tenant: { include: { property: true } }, charge: { select: { type: true, chargeNo: true } }, screenshot: { select: { id: true, verdict: true, bankChecked: true } } },
      orderBy: [{ paidOn: "desc" }, { id: "desc" }],
    }),
    db.tenant.findMany({
      where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      include: { property: true, bed: { include: { room: true } } },
      orderBy: { name: "asc" },
    }),
    isOwner ? db.payment.count({ where: waitingWhere }) : 0,
  ]);
  const payOptions = (await openChargesOfOwner(owner.id)).map(({ tenantName, c }) => ({ id: c.id, open: c.open, label: `${tenantName} · ${c.ref} · ${chargeLabel(t, lang, c)} · ${rupees(c.open)}` }));
  const [runs, pending] = canBank
    ? await Promise.all([
        db.bankCheckRun.findMany({ where: { ownerId: owner.id }, orderBy: { createdAt: "desc" }, take: 6 }),
        db.payment.count({ where: { tenant: { ownerId: owner.id }, amount: { gt: 0 }, reconciledAt: { not: null }, receiptAt: null } }),
      ])
    : [[], 0];
  const last = runs[0];
  const nextFrom = last ? new Date(last.periodTo.getTime() + 86_400_000) : null;
  // The bank check starts with the dates of the payments that are waiting: a day before the earliest to a day after the latest.
  // Payments outside the dates the owner picks simply stay in the waiting tray.
  const waitingDates = canBank
    ? (await db.payment.findMany({
        where: {
          ...waitingWhere,
          method: "UPI",
          AND: [{ OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] }, { OR: [{ bankStatus: null }, { bankStatus: "AMOUNT_UNREAD" }, { bankStatus: "NO_UTR" }] }],
        },
        select: { paidOn: true },
      })).map((x) => x.paidOn)
    : [];
  const waitingRange = bankCheckRange(waitingDates);
  const total = payments.reduce((s, p) => s + p.amount, 0);
  const byMethod = new Map<string, number>();
  for (const p of payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);

  return (
    <>
      <PageHeader
        title={t("paymentsTitle")}
        subtitle={t("paymentsSub")}
        actions={
          <>
            <SheetButton label={"+ " + t("recordPaymentCard")} title={t("recordPaymentCard")} className="btn-primary max-md:hidden" wide testid="record-payment">
          {tenants.length ? (
                <PaymentForm wide charges={payOptions} />
              ) : (
                <p className="text-sm text-muted">{t("addTenantsFirst")}</p>
              )}
            </SheetButton>
              {canBank && (
              <SheetButton label={t("bcTitle")} title={t("bcTitle")} className="btn-secondary" wide testid="bank-check-open" openByDefault={sp.bank === "1"}>
                <div>
              <div className="mb-3 space-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm" data-testid="bank-log">
                {last ? (
                  <>
                    <p className="font-semibold text-brand-900">
                      {t("bcLogTitle")}: {t("bcLogLine", { from: fmtDate(last.periodFrom, lang), to: fmtDate(last.periodTo, lang), on: fmtDate(last.createdAt, lang), n: String(last.checked), res: last.checked === last.matched ? t("bcLogOk") : t("bcLogBad", { n: String(last.checked - last.matched), amt: rupees(last.addedRupees) }) })}
                    </p>
                    <p className="text-brand-800">{t("bcNext", { date: fmtDate(nextFrom!, lang) })}</p>
                    {runs.length > 1 && (
                      <p className="text-xs text-muted">
                        {t("bcEarlier")}: {runs.slice(1).map((r) => `${fmtDate(r.periodFrom, lang)} – ${fmtDate(r.periodTo, lang)}`).join(" · ")}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="font-semibold text-brand-900">{t("bcNever")}</p>
                )}
              </div>
              <BankCheckForm from={toDateInput(waitingRange?.from ?? (nextFrom && nextFrom <= today() ? nextFrom : (last ? today() : new Date(Date.UTC(today().getUTCFullYear(), today().getUTCMonth(), 1)))))} to={toDateInput(waitingRange?.to ?? today())} pending={pending} auto={!!waitingRange} />
                </div>
              </SheetButton>
            )}
            {isOwner && <a href={`/payments/export?month=${month}`} className="btn-secondary max-md:hidden" data-testid="export-xlsx">{t("bcExport")}</a>}
            <Link href="/reminders" className="btn-secondary max-md:hidden">
              {t("remindOverdue")}
            </Link>
            <ActionsSheet label={`⋯ ${t("moreActions")}`} title={t("moreActions")} items={[...(isOwner ? [{ href: `/payments/export?month=${month}`, label: t("bcExport") }] : []), { href: "/reminders", label: t("remindOverdue") }]} />
            {!wait && <MonthPicker base="/payments" month={month} />}
          </>
        }
      />
      <SheetButton label={<><span aria-hidden className="text-2xl leading-none">+</span> {t("recordPaymentCard")}</>} title={t("recordPaymentCard")} className="fab" wide testid="fab">
        {tenants.length ? <PaymentForm wide charges={payOptions} /> : <p className="text-sm text-muted">{t("addTenantsFirst")}</p>}
      </SheetButton>
      <div className="space-y-4">
        <div className="space-y-4">
          <form role="search" className="flex gap-2" data-testid="payments-search">
            <input type="hidden" name="month" value={month} />
            <input type="search" name="q" defaultValue={q} className="input min-w-0 flex-1" placeholder={t("pySearchPh")} aria-label={t("pySearchPh")} enterKeyHint="search" />
            {wait && <input type="hidden" name="wait" value="1" />}
            <button type="submit" className="btn-primary shrink-0">{t("hsSearch")}</button>
          </form>
          {isOwner && (waitingCount > 0 || wait) && (
            <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${wait ? "bg-marigold-100/70" : "bg-canvas"}`} data-testid="pay-wait-bar">
              {wait ? (
                <>
                  <span className="font-semibold text-brand-900">{waitingCount ? t("payWaitHint") : t("payWaitNone")}</span>
                  <Link href={`/payments?month=${month}`} className="font-semibold text-brand-600 underline">{t("payWaitAll")}</Link>
                </>
              ) : (
                <Link href="/payments?wait=1" className="font-semibold text-marigold-700 underline" data-testid="pay-wait-link">{t("payWaitFilter", { n: waitingCount })}</Link>
              )}
            </div>
          )}
          <div className="card flex flex-wrap items-center gap-x-8 gap-y-2 p-4">
            <div>
              <p className="text-xs text-muted uppercase">{t("netReceived")}</p>
              <p className="text-2xl font-bold text-brand-900">{rupees(total)}</p>
            </div>
            {[...byMethod].map(([m, v]) => (
              <div key={m}>
                <p className="text-xs text-muted uppercase">{methodText(t, m)}</p>
                <p className="font-semibold">{rupees(v)}</p>
              </div>
            ))}
          </div>
          {payments.length === 0 ? (
            <EmptyState title={t("noPayments")} body={t("noPaymentsBody")} />
          ) : (
            <>
            <ul className="space-y-2 md:hidden">
              {payments.map((p) => (
                <li key={p.id} className="card row-click flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <Link href={`/tenants/${p.tenantId}`} className="row-link block truncate text-base font-semibold text-brand-900">
                      {p.tenant.name}
                    </Link>
                    <p className="text-sm text-muted">
                      {fmtDate(p.paidOn, lang)} · {methodText(t, p.method)} · {paymentRef(p.id)}
                    </p>
                    {p.reference && <p className="truncate text-xs text-muted">{p.reference}</p>}
                    <ScreenshotLink proof={p.screenshot} />
                    {!p.reconciledAt && p.amount > 0 && (
                      <>
                        <p className="text-xs font-semibold text-marigold-700" data-testid="not-reconciled">{t("rcWaiting")}</p>
                        {isOwner && <PaymentConfirm id={p.id} compact />}
                      </>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-base font-bold ${p.amount < 0 ? "text-red-700" : "text-brand-900"}`}>{rupees(p.amount)}</p>
                    {p.roundingPaise !== 0 && <p className="text-xs text-muted">{t("bcExactShort", { amt: rupeesExact(p.amount * 100 + p.roundingPaise) })}</p>}
                    <Link href={`/payments/${p.id}/receipt`} className="tap text-sm text-brand-600 underline">
                      {t("receipt")}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
            <div className="card hidden overflow-x-auto md:block">
              <table className="table" data-testid="payments-table">
                <thead>
                  <tr>
                    <th>{t("payRefLabel")}</th>
                    <th>{t("bcColDate")}</th>
                    <th>{t("bcColTenant")}</th>
                    <th>{t("bcColProperty")}</th>
                    <th>{t("bcColFor")}</th>
                    <th>{t("colMethod")}</th>
                    <th>{t("bcColUtr")}</th>
                    <th className="text-right">{t("bcColRounded")}</th>
                    <th className="text-right">{t("bcColExact")}</th>
                    <th className="text-right">{t("bcColDiff")}</th>
                    <th className="text-right">{t("bcColBank")}</th>
                    <th>{t("bcColStatus")}</th>
                    <th>{t("bcColReceipt")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const upi = p.amount > 0 && !!p.reference;
                    return (
                      <tr key={p.id} className="row-click">
                        <td className="font-mono text-xs whitespace-nowrap" data-testid="payment-ref">{paymentRef(p.id)}</td>
                        <td className="text-sm whitespace-nowrap text-muted">{fmtDate(p.paidOn, lang)}</td>
                        <td>
                          <Link href={`/tenants/${p.tenantId}`} className="row-link font-medium hover:underline">
                            {p.tenant.name}
                          </Link>
                          <div className="font-mono text-xs text-muted">{tenantCodeText(p.tenant.code)}</div>
                          {p.recordedByName && <div className="text-xs text-muted">{t("recordedByName", { name: p.recordedByName })}</div>}
                        </td>
                        <td className="text-sm">{p.tenant.property.name}</td>
                        <td className="text-sm font-mono" data-testid="pay-for">{p.charge ? chargeRef(p.charge.type, p.charge.chargeNo) : p.forLabel ?? "-"}</td>
                        <td className="text-sm">
                          {methodText(t, p.method)}
                          <ScreenshotLink proof={p.screenshot} />
                        </td>
                        <td className="font-mono text-xs">{p.reference ?? "-"}</td>
                        <td className={`text-right font-semibold ${p.amount < 0 ? "text-red-700" : ""}`}>{rupees(p.amount)}</td>
                        <td className="text-right">{upi ? rupeesExact(p.amount * 100 + p.roundingPaise) : "-"}</td>
                        <td className="text-right text-sm text-muted">{!upi || p.roundingPaise === 0 ? "-" : `${p.roundingPaise > 0 ? "+" : "-"}${rupeesExact(Math.abs(p.roundingPaise))}`}</td>
                        <td className="text-right text-sm">{p.bankAmountPaise === null ? "-" : rupeesExact(p.bankAmountPaise)}</td>
                        <td className="text-sm">{p.bankStatus ? t(`bcStatus_${p.bankStatus}` as MsgKey) : p.method === "UPI" ? t("bcNotChecked") : "-"}</td>
                        <td className="text-sm">
                          {p.reconciledAt ? (p.receiptStatus === "SENT" ? t("bcSent") : t("bcNotSent")) : <span className="font-semibold text-marigold-700" data-testid="not-reconciled">{t("rcWaiting")}</span>}
                          {!p.reconciledAt && isOwner && p.amount > 0 && <PaymentConfirm id={p.id} compact />}
                        </td>
                        <td className="text-right">
                          <Link href={`/payments/${p.id}/receipt`} className="tap text-xs text-brand-600 hover:underline">
                            {t("receipt")}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
