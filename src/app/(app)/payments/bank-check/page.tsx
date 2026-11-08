import Link from "next/link";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { parseDateInput, today, toDateInput } from "@/lib/dates";
import { fmtDate, rupees } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { fmtAmount } from "@/lib/payamount";
import type { MsgKey } from "@/lib/i18n";
import { BankCheckForm } from "@/components/bank-check-form";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Bank check" };

export default async function BankCheckPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const sp = await searchParams;
  const owner = await requireOwner();
  const { t, lang } = await getT();
  const now = today();
  const to = parseDateInput(sp.to) ?? now;
  const from = parseDateInput(sp.from) ?? new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), 1));
  const payments = await db.payment.findMany({
    where: { tenant: { ownerId: owner.id }, method: "UPI", amount: { gt: 0 }, paidOn: { gte: from, lte: to } },
    include: { tenant: { select: { id: true, name: true, property: { select: { name: true } } } } },
    orderBy: [{ paidOn: "desc" }, { id: "desc" }],
  });
  const qs = `from=${toDateInput(from)}&to=${toDateInput(to)}`;
  return (
    <>
      <PageHeader
        back={{ href: "/payments", label: t("paymentsTitle") }}
        title={t("bcTitle")}
        subtitle={t("bcSub")}
        actions={
          <a className="btn-secondary" href={`/export/upi-payments?${qs}`} data-testid="export-upi">
            {t("bcExport")}
          </a>
        }
      />
      <div className="space-y-4">
        <form className="flex flex-wrap items-end gap-3" method="get">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted">{t("bcFrom")}</span>
            <input type="date" name="from" defaultValue={toDateInput(from)} className="input" />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted">{t("bcTo")}</span>
            <input type="date" name="to" defaultValue={toDateInput(to)} className="input" />
          </label>
          <button className="btn-secondary">{t("bcShow")}</button>
        </form>

        <BankCheckForm from={toDateInput(from)} to={toDateInput(to)} />

        {payments.length === 0 ? (
          <EmptyState title={t("bcNone")} />
        ) : (
          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="table" data-testid="upi-table">
                <thead>
                  <tr>
                    <th>{t("bcColDate")}</th>
                    <th>{t("bcColTenant")}</th>
                    <th>{t("bcColProperty")}</th>
                    <th>{t("bcColFor")}</th>
                    <th className="text-right">{t("bcColRounded")}</th>
                    <th className="text-right">{t("bcColExact")}</th>
                    <th className="text-right">{t("bcColDiff")}</th>
                    <th>{t("bcColUtr")}</th>
                    <th className="text-right">{t("bcColBank")}</th>
                    <th>{t("bcColStatus")}</th>
                    <th>{t("bcColReceipt")}</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const exact = p.amount * 100 + p.roundingPaise;
                    return (
                      <tr key={p.id}>
                        <td className="text-sm whitespace-nowrap text-muted">{fmtDate(p.paidOn, lang)}</td>
                        <td><Link href={`/tenants/${p.tenantId}`} className="font-medium hover:underline">{p.tenant.name}</Link></td>
                        <td className="text-sm">{p.tenant.property.name}</td>
                        <td className="text-sm">{p.forLabel ?? "-"}</td>
                        <td className="text-right">{rupees(p.amount)}</td>
                        <td className="text-right font-semibold" data-testid="exact">₹{fmtAmount(exact)}</td>
                        <td className="text-right text-sm text-muted">{p.roundingPaise === 0 ? "-" : `${p.roundingPaise > 0 ? "+" : "-"}${fmtAmount(Math.abs(p.roundingPaise))}`}</td>
                        <td className="font-mono text-xs" data-testid="utr">{p.reference ?? "-"}</td>
                        <td className="text-right text-sm">{p.bankAmountPaise === null ? "-" : `₹${fmtAmount(p.bankAmountPaise)}`}</td>
                        <td className="text-sm">{p.bankStatus ? t(`bcStatus_${p.bankStatus}` as MsgKey) : t("bcNotChecked")}</td>
                        <td className="text-sm">{p.receiptStatus === "SENT" ? t("bcSent") : t("bcNotSent")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
