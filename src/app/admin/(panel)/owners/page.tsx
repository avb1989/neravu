import Link from "next/link";
import { db } from "@/lib/db";
import { activeOwnerIds, isStage, ownerUsage, STAGES } from "@/lib/admin-stats";
import { ownerCode } from "@/lib/ids";
import { rupees } from "@/lib/format";
import { Badge } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin owners" };

const ago = (d: Date | null) => {
  if (!d) return "never";
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

export default async function AdminOwners({ searchParams }: { searchParams: Promise<{ q?: string; stage?: string }> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 60);
  const stage = sp.stage === "NONE" ? "NONE" : sp.stage && isStage(sp.stage) ? sp.stage : "";
  const [owners, usage, active7] = await Promise.all([
    db.owner.findMany({
      where: {
        ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { businessName: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { email: { contains: q, mode: "insensitive" } }] } : {}),
        ...(stage === "NONE" ? { adminStage: null } : stage ? { adminStage: stage } : {}),
      },
      select: { id: true, ownerNo: true, name: true, businessName: true, phone: true, createdAt: true, lastLoginAt: true, adminStage: true, onboardedBy: true, blockedAt: true, approvalStatus: true },
      orderBy: { createdAt: "desc" },
    }),
    ownerUsage(),
    activeOwnerIds(7),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-bold text-brand-900">Owners <span className="text-base font-normal text-muted">({owners.length})</span></h1>
        <a href="/admin/owners/export" className="btn-secondary btn-sm" data-testid="export-owners">Download CSV</a>
      </div>
      <form className="flex flex-wrap gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name, PG name, phone, email" className="input max-w-xs" aria-label="Search owners" />
        <select name="stage" defaultValue={stage} className="input max-w-44" aria-label="Stage">
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
          <option value="NONE">not set</option>
        </select>
        <button className="btn-primary" type="submit">Search</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table" data-testid="owners-table">
          <thead>
            <tr>
              <th>Id</th><th>Owner</th><th>Phone</th><th>Signed up</th><th>Last sign-in</th><th className="text-right">PGs</th><th className="text-right">Beds</th><th className="text-right">Tenants</th>
              <th className="text-right">Rent, 30 days</th><th>Stage</th><th>Onboarded by</th>
            </tr>
          </thead>
          <tbody>
            {owners.length === 0 && <tr><td colSpan={11} className="text-sm text-muted">No owners match.</td></tr>}
            {owners.map((o) => {
              const u = usage(o.id);
              return (
                <tr key={o.id} className="row-click">
                  <td className="font-mono text-xs">{ownerCode(o.ownerNo)}</td>
                  <td className="text-sm">
                    <Link href={`/admin/owners/${o.id}`} className="row-link font-semibold text-brand-700 hover:underline">{o.businessName ?? o.name}</Link>
                    {o.businessName && <span className="block text-xs text-muted">{o.name}</span>}
                    {o.blockedAt && <Badge tone="red">paused</Badge>}
                    {o.approvalStatus === "PENDING" && <Badge tone="amber">waiting for approval</Badge>}
                    {o.approvalStatus === "REJECTED" && <Badge tone="red">not approved</Badge>}
                  </td>
                  <td className="text-sm whitespace-nowrap">{o.phone ?? "-"}</td>
                  <td className="text-sm whitespace-nowrap text-muted">{o.createdAt.toISOString().slice(0, 10)}</td>
                  <td className="text-sm whitespace-nowrap">{active7.has(o.id) ? <span className="font-semibold text-brand-700">{ago(o.lastLoginAt)}</span> : <span className="text-muted">{ago(o.lastLoginAt)}</span>}</td>
                  <td className="text-right">{u.properties}</td>
                  <td className="text-right">{u.beds}</td>
                  <td className="text-right">{u.tenants}</td>
                  <td className="text-right whitespace-nowrap">{u.paid30 ? rupees(u.paid30) : "-"}</td>
                  <td className="text-sm">{o.adminStage ? o.adminStage.toLowerCase() : <span className="text-muted">-</span>}</td>
                  <td className="text-sm">{o.onboardedBy ?? <span className="text-muted">-</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
