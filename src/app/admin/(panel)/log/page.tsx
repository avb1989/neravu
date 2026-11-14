import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin log" };

export default async function AdminLogPage() {
  const rows = await db.adminLog.findMany({ orderBy: { at: "desc" }, take: 100 });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-brand-900">Log <span className="text-base font-normal text-muted">(last 100)</span></h1>
      <div className="card overflow-x-auto">
        <table className="table" data-testid="admin-log">
          <thead><tr><th>When</th><th>What</th><th>Owner</th><th>Detail</th><th>From</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="text-sm text-muted">Nothing yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-sm text-muted">{r.at.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td className="text-sm font-semibold">{r.action}</td>
                <td className="font-mono text-xs">{r.target ?? "-"}</td>
                <td className="text-sm">{r.detail ?? ""}</td>
                <td className="font-mono text-xs text-muted">{r.ip ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
