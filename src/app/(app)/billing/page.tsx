import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { Badge, Card, PageHeader } from "@/components/ui";
import { BillingPay } from "@/components/billing-pay";
import { billingOf, billingPayable, ensureReferralCode } from "@/lib/neravu-billing";
import { ReferralShare } from "@/components/referral-share";
import { appOrigin } from "@/lib/url";
import { MONTH_CHOICES, coveredUntil, daysLeft, invoiceAmount, receiptRef, REFERRAL_CAP_MONTHS, REFERRAL_MONTHS } from "@/lib/billing-rules";

export const dynamic = "force-dynamic";
export const metadata = { title: "Billing" };

const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** What the owner pays Neravu: where they stand, and a Pay button (Neravu's own Razorpay). Only the owner opens this. */
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const owner = await requireOwner();
  const { t } = await getT();
  const sp = await searchParams;
  const now = new Date();
  const b = await billingOf(owner.id, now);
  const until = coveredUntil(b.owner);
  const invoices = await db.billingInvoice.findMany({ where: { ownerId: owner.id, status: "PAID" }, orderBy: { paidAt: "desc" }, take: 12 });
  const code = await ensureReferralCode(owner.id);
  const friends = await db.referral.findMany({ where: { referrerId: owner.id }, orderBy: { createdAt: "desc" }, take: 50, include: { friend: { select: { name: true } } } });
  const earned = friends.reduce((n, f) => n + f.monthsGiven, 0);
  const link = `${await appOrigin()}/signup?ref=${code}`;
  const stateText =
    b.state === "OFF" ? t("billStateOff")
    : b.state === "FREE" ? t("billStateFree", { date: day(until) })
    : b.state === "PAID" ? t("billStatePaid", { date: day(until) })
    : b.state === "DUE" ? t("billStateDue", { date: day(new Date(until.getTime() + 7 * 24 * 3600_000)) })
    : t("billStateLocked");
  const tone = b.state === "DUE" ? "amber" : b.state === "LOCKED" ? "red" : "green";
  const options = b.price && b.pgCount > 0 ? MONTH_CHOICES.map((m) => ({ months: m as number, amount: invoiceAmount(b.pgCount, b.price!, m) })) : [];
  return (
    <>
      <PageHeader title={t("billTitle")} subtitle={t("billSub")} />
      <div className="space-y-4">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-bold text-brand-900" data-testid="bill-state">{stateText}</p>
            <Badge tone={tone}>{b.state === "OFF" ? "—" : t("billDaysLeft", { n: daysLeft(b.owner, now) })}</Badge>
          </div>
          {b.price && (
            <p className="mt-2 text-sm text-muted">
              {t("billPrice", { price: b.price.toLocaleString("en-IN") })} · {t("billYourPgs", { n: b.pgCount })}
              <br />
              {t("billNoCharge")}
            </p>
          )}
          {sp.paid && <p className="mt-3 rounded-xl bg-green-50 p-3 text-sm text-green-900" data-testid="bill-thanks">{t("billThanks")}</p>}
        </Card>
        {b.state !== "OFF" && options.length > 0 && billingPayable() && (
          <Card>
            <BillingPay options={options} />
          </Card>
        )}
        <Card title={t("refTitle")}>
          <div className="space-y-3" data-testid="referral-card">
            <p className="text-sm text-brand-900">{t("refPitch", { n: REFERRAL_MONTHS })}</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
              <li>{t("refStep1")}</li>
              <li>{t("refStep2")}</li>
              <li>{t("refStep3", { n: REFERRAL_MONTHS })}</li>
            </ol>
            <ReferralShare link={link} message={t("refMessage", { link })} />
            <p className="text-sm font-semibold text-brand-900" data-testid="referral-earned">{t("refEarned", { n: earned, max: REFERRAL_CAP_MONTHS })}</p>
            {friends.length > 0 && (
              <ul className="divide-y divide-line text-sm" data-testid="referral-friends">
                {friends.map((f) => (
                  <li key={f.id} className="flex items-center justify-between py-2">
                    <span>{f.friend.name.split(" ")[0]}</span>
                    {f.status === "REWARDED" ? <Badge tone="green">{f.monthsGiven > 0 ? t("refFriendPaid", { n: f.monthsGiven }) : t("refFriendPaidNone")}</Badge> : <Badge tone="gray">{t("refFriendJoined")}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
        <Card title={t("billHistory")}>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted">{t("billHistoryEmpty")}</p>
          ) : (
            <ul className="divide-y divide-line text-sm" data-testid="bill-history">
              {invoices.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-semibold">₹{i.amount.toLocaleString("en-IN")}</span>
                    <span className="block text-xs text-muted">{t("billHistoryRow", { pgs: i.pgCount, months: i.months })}</span>
                  </span>
                  <span className="text-right text-xs text-muted">
                    {i.paidAt ? day(i.paidAt) : ""}
                    {i.receiptNo !== null && (
                      <a href={`/billing/${i.id}/receipt-pdf`} className="block font-semibold text-brand-700 underline" data-testid="bill-receipt">
                        {t("billReceipt")} {receiptRef(i.receiptNo)}
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
