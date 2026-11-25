import Link from "next/link";
import { overview, pct, STAGES } from "@/lib/admin-stats";
import { ownerCode } from "@/lib/ids";
import { rupees } from "@/lib/format";
import { Card } from "@/components/ui";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin overview" };

const Tile = ({ label, value, sub, testid }: { label: string; value: string | number; sub?: string; testid?: string }) => (
  <div className="card p-4" data-testid={testid}>
    <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
    <p className="mt-1 text-2xl font-bold text-brand-900">{value}</p>
    {sub && <p className="text-sm text-muted">{sub}</p>}
  </div>
);

export default async function AdminOverview() {
  const o = await overview();
  const waiting = await db.owner.count({ where: { approvalStatus: "PENDING" } });
  const top = o.funnel[0]?.n ?? 0;
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-brand-900">Overview</h1>
      {waiting > 0 && (
        <Link href="/admin/approvals" className="block rounded-xl bg-marigold-100 px-4 py-3 text-base font-semibold text-marigold-700" data-testid="waiting-banner">
          {waiting} new sign-up{waiting === 1 ? " is" : "s are"} waiting for your approval →
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Owners" value={o.owners} sub={`${o.new7} new this week · ${o.new30} this month`} testid="t-owners" />
        <Tile label="Active owners" value={o.active7} sub={`signed in last 7 days · ${o.active30} in 30`} />
        <Tile label="Properties" value={o.properties} sub={`${o.beds} beds`} />
        <Tile label="Tenants" value={o.tenants} sub={`${o.staff} caretaker accounts`} />
        <Tile label="Rent recorded, 30 days" value={rupees(o.paid30)} sub={`${o.payments30} payments`} />
        <Tile label="Expenses, 30 days" value={o.expenses30} />
        <Tile label="Reminders sent, 7 days" value={o.reminders7} />
        <Tile label="Open repairs" value={o.openRepairs} />
      </div>

      <Card title="Where owners get stuck">
        <p className="mb-3 text-sm text-muted">Each step is a share of everyone who signed up. The drop between two steps is where to send your field person.</p>
        <ul className="space-y-2" data-testid="funnel">
          {o.funnel.map((f) => (
            <li key={f.label} className="grid grid-cols-[11rem_1fr_6rem] items-center gap-3 text-sm">
              <span className="text-ink">{f.label}</span>
              <span className="h-3 rounded-full bg-canvas">
                <span className="block h-3 rounded-full bg-brand-600" style={{ width: `${Math.max(f.n ? 2 : 0, pct(f.n, top))}%` }} />
              </span>
              <span className="text-right font-semibold">{f.n} · {pct(f.n, top)}%</span>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Stages">
          <ul className="flex flex-wrap gap-2 text-sm">
            {STAGES.map((s) => (
              <li key={s} className="rounded-full bg-white px-3 py-1 ring-1 ring-line">
                <Link href={`/admin/owners?stage=${s}`} className="font-semibold text-brand-700">{s.toLowerCase()}</Link> {o.stages[s]}
              </li>
            ))}
            <li className="rounded-full bg-white px-3 py-1 ring-1 ring-line">
              <Link href="/admin/owners?stage=NONE" className="font-semibold text-brand-700">not set</Link> {o.stages.NONE}
            </li>
          </ul>
        </Card>
        <Card title="Latest sign-ups">
          {o.recent.length === 0 ? (
            <p className="text-sm text-muted">Nobody yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {o.recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/admin/owners/${r.id}`} className="font-semibold text-brand-700 hover:underline">{r.businessName ?? r.name}</Link>
                  <span className="text-muted">{r.phone ?? "no phone"} · {r.createdAt.toISOString().slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="text-xs text-muted">Owner ids look like {ownerCode(1)}. This panel shows accounts and totals only: no tenant names, phone numbers or ID documents.</p>
    </div>
  );
}
