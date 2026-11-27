import { db } from "@/lib/db";
import { Badge, Card } from "@/components/ui";
import { ActionForm } from "@/components/action-form";
import { saveBillingPrice, giveFreeMonths } from "@/app/actions/admin";
import { billingPayable, pricePerPg } from "@/lib/neravu-billing";
import { billingState, coveredUntil } from "@/lib/billing-rules";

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
    select: { id: true, ownerNo: true, name: true, createdAt: true, freeUntil: true, paidUntil: true, _count: { select: { properties: true } } },
  });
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
          <p className="mt-2 text-xs text-muted">In the Razorpay dashboard add a webhook to <span className="font-mono">/api/webhooks/razorpay-billing</span> on this site, event &ldquo;payment_link.paid&rdquo;, with that same secret.</p>
          <p className="mt-2 text-sm text-muted">Received so far: ₹{(paid._sum.amount ?? 0).toLocaleString("en-IN")} in {paid._count} payments.</p>
        </Card>
      </div>
      <Card title="Owners">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="billing-owners">
            <thead className="text-xs text-muted"><tr><th className="py-1 pr-3">Owner</th><th className="pr-3">PGs</th><th className="pr-3">Status</th><th className="pr-3">Covered until</th><th>Free months</th></tr></thead>
            <tbody>
              {owners.map((o) => {
                const s = billingState(o, now, price !== null);
                return (
                  <tr key={o.id} className="border-t border-line">
                    <td className="py-2 pr-3 font-semibold">{o.name}</td>
                    <td className="pr-3">{o._count.properties}</td>
                    <td className="pr-3"><Badge tone={tone[s]}>{s === "OFF" ? "not charged" : s.toLowerCase()}</Badge></td>
                    <td className="pr-3">{day(coveredUntil(o))}</td>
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
    </div>
  );
}
