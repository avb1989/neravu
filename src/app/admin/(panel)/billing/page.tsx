import { db } from "@/lib/db";
import { Badge, Card } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { saveBillingPrice, giveFreeMonths, resendBillingReceipt, rewardReferralNow, revokeReferralNow } from "@/app/actions/admin";
import { billingPayable, pricePerPg } from "@/lib/neravu-billing";
import { billingState, coveredUntil, receiptRef, REFERRAL_CAP_DAYS } from "@/lib/billing-rules";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin billing" };

const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** What owners pay Neravu: the flat price, whether Razorpay is set up, each owner's standing, and free months. */
export default async function AdminBilling() {
  const price = await pricePerPg();
  const now = new Date();
  const owners = await db.owner.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, ownerNo: true, name: true, createdAt: true, freeUntil: true, paidUntil: true, referredBy: { select: { referrer: { select: { name: true } } } }, _count: { select: { properties: true } } },
  });
  const payments = await db.billingInvoice.findMany({ where: { status: "PAID" }, orderBy: { paidAt: "desc" }, take: 30, include: { owner: { select: { name: true, email: true } } } });
  const referrals = await db.referral.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { referrer: { select: { name: true } }, friend: { select: { name: true } } } });
  const daysGiven = referrals.reduce((n, r) => n + (r.status === "REWARDED" ? r.daysGiven : 0), 0);
  const paid = await db.billingInvoice.aggregate({ where: { status: "PAID" }, _sum: { amount: true }, _count: true });
  const tone = { OFF: "gray", FREE: "green", PAID: "green", DUE: "amber", LOCKED: "red" } as const;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-brand-900">Billing</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Price">
          <ActionForm action={saveBillingPrice} submitLabel="Save price">
            <label className="block text-sm font-semibold">
              Rupees per PG per month
              <input name="price" inputMode="numeric" className="input mt-1" defaultValue={price ?? ""} placeholder="e.g. 499" data-testid="billing-price" />
            </label>
            <p className="text-xs text-muted">Until a price is saved, no owner is charged and owners see &ldquo;Free for now&rdquo;. Each owner pays this for every PG they run, for 1, 3 or 12 months at a time.</p>
          </ActionForm>
        </Card>
        <Card title="Razorpay">
          <p className="text-sm">{billingPayable() ? <Badge tone="green">keys in place</Badge> : <Badge tone="red">keys missing</Badge>} <span className="text-muted">NERAVU_RZP_KEY_ID and NERAVU_RZP_KEY_SECRET in Vercel</span></p>
          <p className="mt-2 text-sm">{process.env.NERAVU_RZP_WEBHOOK_SECRET ? <Badge tone="green">webhook secret in place</Badge> : <Badge tone="red">webhook secret missing</Badge>} <span className="text-muted">NERAVU_RZP_WEBHOOK_SECRET in Vercel</span></p>
          <p className="mt-2 text-xs text-muted">In the Razorpay dashboard add a webhook to <span className="font-mono">/api/webhooks/razorpay-billing</span> on this site, events &ldquo;payment_link.paid&rdquo; and &ldquo;refund.processed&rdquo; (the second takes back paid time and referral days when you refund), with that same secret.</p>
          <p className="mt-2 text-sm text-muted">Received so far: ₹{(paid._sum.amount ?? 0).toLocaleString("en-IN")} in {paid._count} payments.</p>
        </Card>
      </div>
      <Card title="Owners">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="billing-owners">
            <thead className="text-xs text-muted"><tr><th className="py-1 pr-3">Owner</th><th className="pr-3">PGs</th><th className="pr-3">Status</th><th className="pr-3">Covered until</th><th className="pr-3">Referred by</th><th>Free months</th></tr></thead>
            <tbody>
              {owners.map((o) => {
                const s = billingState(o, now, price !== null);
                return (
                  <tr key={o.id} className="border-t border-line">
                    <td className="py-2 pr-3 font-semibold">{o.name}</td>
                    <td className="pr-3">{o._count.properties}</td>
                    <td className="pr-3"><Badge tone={tone[s]}>{s === "OFF" ? "not charged" : s.toLowerCase()}</Badge></td>
                    <td className="pr-3">{day(coveredUntil(o))}</td>
                    <td className="pr-3 text-muted">{o.referredBy?.referrer.name ?? "—"}</td>
                    <td>
                      <span className="flex gap-1">
                        {[1, 3, 12].map((m) => (
                          <form key={m} action={giveFreeMonths.bind(null, o.id, m)}>
                            <button type="submit" className="btn-secondary btn-sm">+{m}</button>
                          </form>
                        ))}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card title="Payments and receipts">
        {payments.length === 0 ? (
          <p className="text-sm text-muted">No payments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="billing-payments">
              <thead className="text-xs text-muted"><tr><th className="py-1 pr-3">Receipt</th><th className="pr-3">Owner</th><th className="pr-3">Amount</th><th className="pr-3">Paid</th><th className="pr-3">Covers</th><th>Receipt</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-2 pr-3 font-mono">{p.receiptNo !== null ? receiptRef(p.receiptNo) : "—"}</td>
                    <td className="pr-3 font-semibold">{p.owner.name}</td>
                    <td className="pr-3">₹{p.amount.toLocaleString("en-IN")} <span className="text-xs text-muted">({p.pgCount} PG × {p.months} mo)</span></td>
                    <td className="pr-3">{p.paidAt ? day(p.paidAt) : "—"}</td>
                    <td className="pr-3">{p.coverFrom && p.coverTo ? `${day(p.coverFrom)} to ${day(p.coverTo)}` : "—"}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        {p.receiptNo !== null && <a href={`/admin/billing/${p.id}/receipt-pdf`} className="font-semibold text-brand-700 underline">PDF</a>}
                        {p.receiptNo !== null && p.owner.email && (
                          <form action={resendBillingReceipt.bind(null, p.id)}>
                            <button type="submit" className="btn-secondary btn-sm">Email again</button>
                          </form>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title="Referrals">
        <p className="mb-2 text-sm text-muted" data-testid="referral-summary">
          {referrals.length} joined through a friend's link · {referrals.filter((r) => r.status === "REWARDED").length} paid · {daysGiven} free days given. A friend's first confirmed payment gives the owner who brought them up to 30 free days, never worth more than what the friend paid, up to {REFERRAL_CAP_DAYS} days per owner (owners are not told about this limit). Paying with the referrer's own mobile, email or UPI ID is blocked, and a refund takes the days back.
        </p>
        {referrals.length === 0 ? (
          <p className="text-sm text-muted">No referrals yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm" data-testid="billing-referrals">
              <thead className="text-xs text-muted"><tr><th className="py-1 pr-3">Brought by</th><th className="pr-3">New owner</th><th className="pr-3">Joined</th><th className="pr-3">Status</th><th>Free months</th></tr></thead>
              <tbody>
                {referrals.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="py-2 pr-3 font-semibold">{r.referrer.name}</td>
                    <td className="pr-3">{r.friend.name}</td>
                    <td className="pr-3">{day(r.createdAt)}</td>
                    <td className="pr-3">
                      {r.status === "REWARDED" ? <Badge tone="green">paid</Badge>
                        : r.status === "BLOCKED" ? <Badge tone="red">blocked</Badge>
                        : r.status === "REVOKED" ? <Badge tone="amber">taken back</Badge>
                        : <Badge tone="gray">waiting for first payment</Badge>}
                      {r.blockedWhy && <span className="block text-xs text-red-700">{r.blockedWhy}</span>}
                    </td>
                    <td>
                      {r.status === "REWARDED" ? (
                        <span className="flex items-center gap-2">
                          +{r.daysGiven} days
                          <form action={revokeReferralNow.bind(null, r.friendId)}>
                            <button type="submit" className="btn-secondary btn-sm">Take back</button>
                          </form>
                        </span>
                      ) : r.status === "REVOKED" ? (
                        "—"
                      ) : (
                        <form action={rewardReferralNow.bind(null, r.friendId)}>
                          <button type="submit" className="btn-secondary btn-sm">Give 30 days now</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
