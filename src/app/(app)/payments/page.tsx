import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { monthRange, periodKey, today } from "@/lib/dates";
import { chargeText, fmtDate, fmtPeriod, methodText, rupees, rupeesExact } from "@/lib/format";
import { allowed } from "@/lib/permissions";
import { paymentRef, tenantCodeText } from "@/lib/ids";
import { paymentSearchWhere } from "@/lib/payment-search";
import { notFoundWhere, paymentState, waitingWhere, bankWaitingWhere, type PaymentState } from "@/lib/payment-state";
import type { MsgKey } from "@/lib/i18n/messages";
import { getT } from "@/lib/i18n/server";
import { MonthPicker } from "@/components/month-picker";
import { PaymentConfirm } from "@/components/payment-confirm";
import { PaymentForm } from "@/components/payment-form";
import { PaymentsTabs } from "@/components/payments-tabs";
import { RowSheet } from "@/components/row-sheet";
import { PhotoThumb, ViewerLink } from "@/components/photo-lightbox";
import { chargeLabel, openChargesOfOwner } from "@/lib/charge-pay-db";
import { EmptyState, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { ActionsSheet } from "@/components/actions-sheet";

export const metadata = { title: "Payments" };

type Filter = "wait" | "ok" | "bad" | "all";
const FILTERS: Filter[] = ["wait", "ok", "bad", "all"];

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ month?: string; q?: string; f?: string; bank?: string; wait?: string }> }) {
  const sp = await searchParams;
  // Old links: ?bank=1 opened the pop-up, ?wait=1 filtered the list.
  if (sp.bank === "1") redirect("/payments/bank-check");
  const { owner, staff, roles } = await requireActor();
  const { t, lang } = await getT();
  const month = sp.month && monthRange(sp.month) ? sp.month : periodKey(today());
  const range = monthRange(month)!;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const found = paymentSearchWhere(q);
  const isOwner = !staff;
  // The bank check is also for staff whose role can do it (accountant, co-owner).
  const canBank = isOwner || allowed({ owner: false, roles }, "finance.edit");
  const mine = { tenant: { ownerId: owner.id } };

  const [waitingCount, notFoundCount, waitingSum, confirmedSum, bankWaiting] = await Promise.all([
    db.payment.count({ where: { ...mine, ...waitingWhere() } }),
    db.payment.count({ where: { ...mine, ...notFoundWhere() } }),
    db.payment.aggregate({ where: { ...mine, ...waitingWhere() }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { ...mine, amount: { gt: 0 }, reconciledAt: { not: null }, paidOn: { gte: range.start, lt: range.end } }, _sum: { amount: true } }),
    canBank ? db.payment.count({ where: { ...mine, ...bankWaitingWhere() } }) : 0,
  ]);

  // The list always opens on All, unless the link or the owner picked another one. Nothing is remembered from the last visit.
  const asked = (sp.f ?? (sp.wait === "1" ? "wait" : "")) as Filter;
  const filter: Filter = FILTERS.includes(asked) && (asked !== "wait" || isOwner) ? asked : "all";
  // Without a search, All and Confirmed show one month. A search looks through every month, so a payment is found wherever it is.
  const monthly = (filter === "ok" || filter === "all") && !found;
  const stateWhere =
    filter === "wait" ? waitingWhere() : filter === "bad" ? notFoundWhere() : filter === "ok" ? { amount: { gt: 0 }, reconciledAt: { not: null } } : {};
  const payments = await db.payment.findMany({
    where: {
      ...mine,
      ...stateWhere,
      ...(monthly ? { paidOn: { gte: range.start, lt: range.end } } : {}),
      ...(found ?? {}),
    },
    include: { tenant: { include: { property: true } }, charge: { select: { type: true, chargeNo: true, period: true, description: true } }, screenshot: { select: { id: true, verdict: true, bankChecked: true } } },
    orderBy: [{ paidOn: "desc" }, { id: "desc" }],
    take: 300,
  });
  const tenants = await db.tenant.count({ where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } } });
  const payOptions = (await openChargesOfOwner(owner.id)).map(({ tenantName, c }) => ({ id: c.id, open: c.open, label: `${tenantName} · ${c.ref} · ${chargeLabel(t, lang, c)} · ${rupees(c.open)}` }));

  const href = (f: Filter) => `/payments?f=${f}${monthly || f === "ok" || f === "all" ? `&month=${month}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const chip = (on: boolean) => `whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`;

  // What a payment was for, in words ("Rent for November"), not a code.
  const forText = (p: (typeof payments)[number]): string => {
    const c = p.charge;
    if (!c) return p.forLabel ?? "";
    if (c.type === "RENT" && c.period) return t("rentForMonth", { month: fmtPeriod(c.period, lang) });
    const base = chargeText(t, c.type);
    return c.type === "OTHER" || c.type === "MAINTENANCE" ? `${base} · ${c.description.slice(0, 40)}` : base;
  };
  const stateText = (s: PaymentState) => t((s === "CONFIRMED" ? "ptStateConfirmed" : s === "NOT_FOUND" ? "ptStateNotFound" : s === "REFUND" ? "ptStateRefund" : "ptStateWaiting") as MsgKey);
  const pill = (s: PaymentState) => (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${s === "CONFIRMED" ? "bg-brand-50 text-brand-700" : s === "NOT_FOUND" ? "bg-red-50 text-red-700" : s === "REFUND" ? "bg-canvas text-muted" : "bg-marigold-100 text-marigold-700"}`}
      data-testid="pay-state"
      data-state={s}
    >
      {stateText(s)}
    </span>
  );

  const head = isOwner ? (waitingCount > 0 ? t("ptHeadWaiting", { n: waitingCount }) : t("ptHeadNone")) : t("paymentsSub");
  const sheetFor = (p: (typeof payments)[number], s: PaymentState) => (
    <div className="space-y-3" data-testid="pay-sheet">
      <p className="text-3xl font-bold text-brand-900">{rupees(p.amount)}</p>
      <div>{pill(s)}</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {forText(p) && (<><dt className="text-muted">{t("ptFor")}</dt><dd className="text-right font-semibold">{forText(p)}</dd></>)}
        <dt className="text-muted">{t("ptDate")}</dt><dd className="text-right font-semibold">{fmtDate(p.paidOn, lang)}</dd>
        <dt className="text-muted">{t("ptPaidBy")}</dt><dd className="text-right font-semibold">{methodText(t, p.method)}</dd>
        {p.reference && (<><dt className="text-muted">{t("ptUtr")}</dt><dd className="text-right font-mono font-semibold">{p.reference}</dd></>)}
        <dt className="text-muted">{t("ptBank")}</dt>
        <dd className="text-right font-semibold">{p.bankAmountPaise !== null ? `${rupeesExact(p.bankAmountPaise)}${p.bankStatus ? ` · ${t(`bcStatus_${p.bankStatus}` as MsgKey)}` : ""}` : p.method === "UPI" ? t("ptNotChecked") : "-"}</dd>
        <dt className="text-muted">{t("ptPayNo")}</dt><dd className="text-right font-semibold">{paymentRef(p.id)}</dd>
      </dl>
      <ul className="space-y-1.5 text-sm" data-testid="pay-timeline">
        <li className="font-semibold">✓ {t("ptTlPaid")}</li>
        <li className="font-semibold">✓ {p.screenshot ? t("ptTlShot") : t("ptTlRecorded", { name: p.recordedByName ?? t("ptYou") })}</li>
        <li className={p.reconciledAt || p.bankStatus ? "font-semibold" : "text-muted"}>{p.reconciledAt || p.bankStatus ? "✓" : "○"} {t("ptTlBank")}</li>
        <li className={p.receiptStatus === "SENT" ? "font-semibold" : "text-muted"}>{p.receiptStatus === "SENT" ? "✓" : "○"} {t("ptTlReceipt")}</li>
      </ul>
      {p.screenshot && <ViewerLink src={`/proof/${p.screenshot.id}`} alt={t("ptViewShot")} label={t("ptViewShot")} className="btn-secondary w-full justify-center" />}
      {s === "WAITING" && isOwner ? (
        <PaymentConfirm id={p.id} big />
      ) : (
        <div className="flex gap-2">
          {p.amount > 0 && s === "CONFIRMED" && <Link href={`/payments/${p.id}/receipt`} className="btn-secondary flex-1">{t("ptOpenReceipt")}</Link>}
          <Link href={`/tenants/${p.tenantId}`} className="btn-secondary flex-1">{t("ptTenantPage")}</Link>
        </div>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("paymentsTitle")}
        subtitle={head}
        actions={
          <>
            <SheetButton label={"+ " + t("recordPaymentCard")} title={t("recordPaymentCard")} className="btn-primary max-md:hidden" wide testid="record-payment">
              {tenants ? <PaymentForm wide charges={payOptions} /> : <p className="text-sm text-muted">{t("addTenantsFirst")}</p>}
            </SheetButton>
            <ActionsSheet
              label={`⋯ ${t("moreActions")}`}
              title={t("moreActions")}
              className="btn-secondary grow-0!"
              items={[...(isOwner ? [{ href: `/payments/export?month=${month}`, label: t("bcExport") }] : []), { href: "/reminders", label: t("remindOverdue") }]}
            />
          </>
        }
      />
      <SheetButton label={<><span aria-hidden className="text-2xl leading-none">+</span> {t("recordPaymentCard")}</>} title={t("recordPaymentCard")} className="fab" wide testid="fab">
        {tenants ? <PaymentForm wide charges={payOptions} /> : <p className="text-sm text-muted">{t("addTenantsFirst")}</p>}
      </SheetButton>

      {canBank && <PaymentsTabs active="payments" bankWaiting={bankWaiting} />}

      <div className="space-y-4">
        <div className="card flex flex-wrap items-center gap-x-8 gap-y-2 p-4" data-testid="pay-summary">
          <div>
            <p className="text-2xl font-bold text-brand-900">{rupees(confirmedSum._sum.amount ?? 0)}</p>
            <p className="text-xs text-muted">{t("ptSumConfirmed", { month: fmtPeriod(month, lang) })}</p>
          </div>
          {isOwner && (
            <div>
              <p className={`text-2xl font-bold ${waitingCount ? "text-marigold-700" : "text-brand-900"}`}>{rupees(waitingSum._sum.amount ?? 0)}</p>
              <p className="text-xs text-muted">{t("ptSumWaiting")}</p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label={t("paymentsTitle")} data-testid="pay-filters">
          {isOwner && (
            <Link href={href("wait")} className={chip(filter === "wait")} aria-current={filter === "wait" ? "true" : undefined} data-testid="chip-wait">
              {t("ptNeedOk")} {waitingCount}
            </Link>
          )}
          <Link href={href("ok")} className={chip(filter === "ok")} aria-current={filter === "ok" ? "true" : undefined} data-testid="chip-ok">{t("ptConfirmed")}</Link>
          <Link href={href("bad")} className={chip(filter === "bad")} aria-current={filter === "bad" ? "true" : undefined} data-testid="chip-bad">
            {t("ptNotFound")}{notFoundCount > 0 ? ` ${notFoundCount}` : ""}
          </Link>
          <Link href={href("all")} className={chip(filter === "all")} aria-current={filter === "all" ? "true" : undefined} data-testid="chip-all">{t("ptAll")}</Link>
        </div>

        <div className="space-y-2">
          <form role="search" className="flex gap-2" data-testid="payments-search">
            <input type="hidden" name="f" value={filter} />
            <input type="hidden" name="month" value={month} />
            <input type="search" name="q" defaultValue={q} className="input min-w-0 flex-1" placeholder={t("ptSearchPh")} aria-label={t("ptSearchPh")} enterKeyHint="search" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" />
            <button type="submit" className="btn-primary shrink-0">{t("hsSearch")}</button>
          </form>
          {monthly && <div className="flex"><MonthPicker base={`/payments?f=${filter}`} month={month} /></div>}
          {found && <p className="px-1 text-xs text-muted" data-testid="pay-search-note">{t("ptSearchAll")}</p>}
        </div>

        {payments.length === 0 ? (
          <EmptyState title={found ? t("ptNoMatch", { q }) : filter === "wait" ? t("ptHeadNone") : t("noPayments")} body={found ? t("ptNoMatchBody") : filter === "wait" ? t("ptNothing") : t("noPaymentsBody")} />
        ) : (
          <>
            <ul className="space-y-2 md:hidden" data-testid="pay-cards">
              {payments.map((p) => {
                const s = paymentState(p);
                return (
                  <li key={p.id} className="card p-3.5" data-testid="pay-card">
                    <RowSheet title={p.tenant.name} sheet={sheetFor(p, s)}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-bold text-brand-900">{p.tenant.name}</p>
                          <p className="truncate text-sm text-muted">{[forText(p), fmtDate(p.paidOn, lang)].filter(Boolean).join(" · ")}</p>
                        </div>
                        <p className={`shrink-0 text-lg font-bold ${p.amount < 0 ? "text-red-700" : "text-brand-900"}`}>{rupees(p.amount)}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        {pill(s)}
                        <span className="truncate text-xs text-muted">{methodText(t, p.method)}{p.reference ? ` · …${p.reference.slice(-4)}` : ""}</span>
                      </div>
                    </RowSheet>
                    {s === "WAITING" && isOwner && <div className="mt-3"><PaymentConfirm id={p.id} big /></div>}
                  </li>
                );
              })}
            </ul>

            <div className="card hidden overflow-x-auto md:block">
              <table className="table [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap" data-testid="payments-table">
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
                    <th>{t("ptColState")}</th>
                    <th>{t("ptColShot")}</th>
                    <th />
                    <th>{t("bcColReceipt")}</th>
                    <th className="text-right">{t("bcColExact")}</th>
                    <th className="text-right">{t("bcColDiff")}</th>
                    <th className="text-right">{t("bcColBank")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const s = paymentState(p);
                    const upi = p.amount > 0 && !!p.reference;
                    return (
                      <tr key={p.id} className="row-click" data-testid="pay-row">
                        <td className="font-mono text-xs" data-testid="payment-ref">{paymentRef(p.id)}</td>
                        <td className="text-sm text-muted">{fmtDate(p.paidOn, lang)}</td>
                        <td>
                          <Link href={`/tenants/${p.tenantId}`} className="row-link font-medium hover:underline">{p.tenant.name}</Link>
                          <div className="font-mono text-xs text-muted">{tenantCodeText(p.tenant.code)}</div>
                          {p.recordedByName && <div className="text-xs text-muted">{t("recordedByName", { name: p.recordedByName })}</div>}
                        </td>
                        <td className="text-sm">{p.tenant.property.name}</td>
                        <td className="text-sm" data-testid="pay-for">{forText(p) || "-"}</td>
                        <td className="text-sm">{methodText(t, p.method)}</td>
                        <td className="font-mono text-xs">{p.reference ?? "-"}</td>
                        <td className={`text-right font-semibold ${p.amount < 0 ? "text-red-700" : ""}`}>{rupees(p.amount)}</td>
                        <td>{pill(s)}</td>
                        <td>
                          {p.screenshot ? (
                            <span className="flex items-center gap-2">
                              <PhotoThumb src={`/proof/${p.screenshot.id}`} alt={t("ptColShot")} className="h-14 w-10" />
                              {p.screenshot.verdict !== "PASS" && <span className={`text-xs font-semibold ${p.screenshot.verdict === "REJECT" ? "text-red-700" : "text-marigold-700"}`}>{t(`pfVerdict_${p.screenshot.verdict}` as MsgKey)}</span>}
                            </span>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td>{s === "WAITING" && isOwner && <PaymentConfirm id={p.id} />}</td>
                        <td className="text-sm">
                          {p.amount > 0 && s === "CONFIRMED" ? (
                            <Link href={`/payments/${p.id}/receipt`} className="tap text-brand-600 hover:underline">{t("receipt")}{p.receiptStatus === "SENT" ? ` · ${t("bcSent")}` : ` · ${t("bcNotSent")}`}</Link>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="text-right">{upi ? rupeesExact(p.amount * 100 + p.roundingPaise) : "-"}</td>
                        <td className="text-right text-sm text-muted">{!upi || p.roundingPaise === 0 ? "-" : `${p.roundingPaise > 0 ? "+" : "-"}${rupeesExact(Math.abs(p.roundingPaise))}`}</td>
                        <td className="text-right text-sm">{p.bankAmountPaise === null ? "-" : rupeesExact(p.bankAmountPaise)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}
