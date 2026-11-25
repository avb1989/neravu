import Link from "next/link";
import { db } from "@/lib/db";
import { approveOwner, rejectOwner } from "@/app/actions/admin";
import { ActionButton } from "@/components/today-actions";
import { Card } from "@/components/ui";
import { ownerCode } from "@/lib/ids";

export const dynamic = "force-dynamic";
export const metadata = { title: "Approvals" };

/** New sign-ups wait here. Nobody on a waiting account can sign in or see the app until it is approved. */
export default async function ApprovalsPage() {
  const [pending, rejected] = await Promise.all([
    db.owner.findMany({ where: { approvalStatus: "PENDING" }, orderBy: { createdAt: "asc" }, select: { id: true, ownerNo: true, name: true, phone: true, email: true, createdAt: true, language: true } }),
    db.owner.findMany({ where: { approvalStatus: "REJECTED" }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, ownerNo: true, name: true, phone: true, createdAt: true } }),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-brand-900">Approvals</h1>
      <p className="text-sm text-muted">New sign-ups wait here. Until you approve one, that person cannot sign in or see the app. You get a WhatsApp message for each new sign-up.</p>
      <Card title={`Waiting for approval (${pending.length})`}>
        {pending.length === 0 ? (
          <p className="text-sm text-muted" data-testid="no-pending">Nobody is waiting.</p>
        ) : (
          <ul className="divide-y divide-line" data-testid="pending-list">
            {pending.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3" data-testid="pending-row">
                <div className="min-w-0">
                  <p className="font-semibold text-brand-900">{o.name} <span className="font-mono text-xs text-muted">{ownerCode(o.ownerNo)}</span></p>
                  <p className="text-sm text-muted">{o.phone ?? "no phone"}{o.email ? ` · ${o.email}` : ""} · {o.createdAt.toISOString().slice(0, 16).replace("T", " ")} · {o.language}</p>
                </div>
                <div className="flex gap-2">
                  <ActionButton
                    action={async () => {
                      "use server";
                      await approveOwner(o.id);
                    }}
                    label="Approve"
                    className="btn-primary btn-sm"
                  />
                  <ActionButton
                    action={async () => {
                      "use server";
                      await rejectOwner(o.id);
                    }}
                    label="Reject"
                    confirm="Do not approve this sign-up? They will not be able to sign in. You can still approve them later."
                    className="btn-danger btn-sm"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {rejected.length > 0 && (
        <Card title="Not approved (latest 20)">
          <ul className="divide-y divide-line text-sm">
            {rejected.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span>{o.name} · {o.phone ?? "no phone"} · {o.createdAt.toISOString().slice(0, 10)}</span>
                <ActionButton
                  action={async () => {
                    "use server";
                    await approveOwner(o.id);
                  }}
                  label="Approve after all"
                  className="btn-secondary btn-sm"
                />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted"><Link href="/admin/owners" className="underline">All owners</Link></p>
    </div>
  );
}
