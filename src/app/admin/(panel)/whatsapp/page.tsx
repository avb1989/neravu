import { db } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { WaFlowsView } from "@/components/wa-flows-view";
import { getT } from "@/lib/i18n/server";
import { WA_FLOWS } from "@/lib/wa-flows";
import { estimateCost, ratesFromEnv } from "@/lib/wa-cost";
import { whatsappConfigured } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin WhatsApp" };

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/**
 * The same WhatsApp list the owners see, plus what only the admin sees: how many of each message went out in the last 30 days and how
 * many failed, and this month's count with a rough cost. (Counts start from when this page was added; older messages were not counted.)
 */
export default async function AdminWhatsApp() {
  const { t } = await getT();
  const now = new Date();
  const since30 = new Date(now.getTime() - 30 * 86_400_000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const [byFlow, month, lastMonth, firstEver] = await Promise.all([
    db.waSend.groupBy({ by: ["flow", "ok"], where: { createdAt: { gte: since30 } }, _count: { _all: true } }).catch(() => []),
    db.waSend.groupBy({ by: ["via", "ok"], where: { createdAt: { gte: monthStart } }, _count: { _all: true } }).catch(() => []),
    db.waSend.groupBy({ by: ["via"], where: { createdAt: { gte: lastMonthStart, lt: monthStart }, ok: true }, _count: { _all: true } }).catch(() => []),
    db.waSend.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }).catch(() => null),
  ]);
  const sent = new Map<string, { ok: number; failed: number }>();
  for (const r of byFlow) {
    const e = sent.get(r.flow) ?? { ok: 0, failed: 0 };
    if (r.ok) e.ok += r._count._all;
    else e.failed += r._count._all;
    sent.set(r.flow, e);
  }
  const countVia = (rows: { via: string; ok?: boolean; _count: { _all: number } }[], ok = true) => {
    const tpl = rows.filter((r) => r.via === "TEMPLATE" && (r.ok ?? true) === ok).reduce((s, r) => s + r._count._all, 0);
    const svc = rows.filter((r) => r.via !== "TEMPLATE" && (r.ok ?? true) === ok).reduce((s, r) => s + r._count._all, 0);
    return { template: tpl, service: svc };
  };
  const thisMonth = countVia(month);
  const failedMonth = countVia(month, false);
  const prev = countVia(lastMonth);
  const rates = ratesFromEnv();
  const cost = estimateCost(thisMonth, rates);
  const unlabelled = sent.get("other");
  const known = new Set(WA_FLOWS.map((f) => f.id));
  const unknown = [...sent.entries()].filter(([id]) => id !== "other" && !known.has(id));

  return (
    <>
      <PageHeader title={t("waFlowsTitle")} subtitle="The list owners see, plus counts and cost (admin only)." actions={whatsappConfigured() ? undefined : <Badge tone="amber">{t("waOff")}</Badge>} />
      <Card title="This month (admin only)" className="mb-4">
        <div className="space-y-2 text-sm" data-testid="wa-month">
          <p>
            <b data-testid="wa-month-template">{thisMonth.template}</b> template messages and <b data-testid="wa-month-service">{thisMonth.service}</b> normal messages accepted by WhatsApp;{" "}
            <b data-testid="wa-month-failed">{failedMonth.template + failedMonth.service}</b> failed. Last month: {prev.template} template, {prev.service} normal.
          </p>
          <p data-testid="wa-cost">
            {cost.total !== null ? (
              <>Rough cost this month: <b>{inr(cost.total)}</b> ({inr(cost.template ?? 0)} for templates, {inr(cost.service ?? 0)} for normal messages after {rates.freeService} free).</>
            ) : (
              <>
                No estimate yet. Set the rates in Vercel, in INR per message from Meta&apos;s rate card for India: <code>WA_RATE_TEMPLATE</code>, <code>WA_RATE_SERVICE</code>, and <code>WA_FREE_SERVICE</code> (free normal messages a month).
                {cost.template !== null && <> Templates alone: {inr(cost.template)}.</>}
              </>
            )}
          </p>
          <p className="text-xs text-muted">
            An estimate only: it counts messages WhatsApp accepted, and Meta charges for delivered ones by its own rules and categories. Counts start{" "}
            {firstEver ? `on ${firstEver.createdAt.toISOString().slice(0, 10)}` : "when the first message goes out after this was added"}; no phone numbers or message text are kept.
          </p>
          {(unlabelled || unknown.length > 0) && (
            <p className="rounded-lg bg-marigold-50 px-3 py-2 text-marigold-900" data-testid="wa-unlabelled">
              {unlabelled ? `${unlabelled.ok + unlabelled.failed} messages in the last 30 days were not labelled with a message above. ` : ""}
              {unknown.length > 0 ? `Labels not in the list: ${unknown.map(([id]) => id).join(", ")}.` : ""} Label them in the code and add them to the list.
            </p>
          )}
        </div>
      </Card>
      <WaFlowsView
        t={t}
        extra={(id) => {
          const s = sent.get(id) ?? { ok: 0, failed: 0 };
          return (
            <div className="grid gap-0.5 sm:grid-cols-[9rem_1fr] sm:gap-3" data-testid={`wa-stat-${id}`}>
              <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Last 30 days (admin)</dt>
              <dd className="text-sm">
                {s.ok} sent{s.failed ? <>, <span className="font-semibold text-red-700">{s.failed} failed</span></> : ", 0 failed"}
              </dd>
            </div>
          );
        }}
      />
    </>
  );
}
