import Link from "next/link";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { addDays, today } from "@/lib/dates";
import { fmtDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import type { TFn } from "@/lib/i18n";
import { summarize, taskState } from "@/lib/tasks-rules";
import { taskBoard } from "@/lib/tasks";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Task history" };

type P = Record<string, string | number>;

/** The owner's view of how the daily jobs went, day by day: done, done late, skipped (with the reason), not done. */
export default async function TaskHistoryPage() {
  const owner = await requireOwner();
  const { t, lang } = await getT();
  const asOf = today();
  const now = new Date();
  await taskBoard(owner.id, asOf, now);
  const rows = await db.dayTask.findMany({ where: { ownerId: owner.id, day: { gte: addDays(asOf, -13), lte: asOf } }, orderBy: [{ day: "desc" }, { dueAt: "asc" }] });
  const days = [...new Set(rows.map((r) => r.day.getTime()))];
  const title = (r: (typeof rows)[number]) => {
    const p = (r.params ?? {}) as P;
    return t(`tk_${r.kind}` as Parameters<TFn>[0], { ...p, amt: `₹${Number(p.amt ?? 0).toLocaleString("en-IN")}`, days: Number(p.days ?? 0) } as Record<string, string | number>);
  };
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader back={{ href: "/dashboard", label: t("navDashboard") }} title={t("tkHistoryTitle")} subtitle={t("tkHistorySub")} />
      <div className="space-y-4" data-testid="task-history">
        {days.length === 0 && <Card><p className="text-sm text-muted">{t("tkNone")}</p></Card>}
        {days.map((ms) => {
          const day = new Date(ms);
          const list = rows.filter((r) => r.day.getTime() === ms);
          const isToday = ms === asOf.getTime();
          // A past day is judged at its end; today as it stands now.
          const at = isToday ? now : new Date(ms + 24 * 3600_000);
          const s = summarize(list, at);
          const bad = list.filter((r) => ["skipped", "late"].includes(taskState(r, at)) || (r.status === "OPEN" && !isToday));
          return (
            <Card key={ms} title={`${fmtDate(day, lang)}${isToday ? ` · ${t("todayLower")}` : ""} · ${t("tkWaHead", { done: s.done, total: s.total })}`}>
              <p className="mb-2 text-sm text-muted">{t("tkWaDetail", { late: s.late, skipped: s.skipped, missed: s.open })}</p>
              {bad.length > 0 && (
                <ul className="divide-y divide-line text-sm">
                  {bad.map((r) => (
                    <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2">
                      <span className="font-medium text-brand-900">{title(r)}</span>
                      <span className={r.status === "SKIPPED" ? "text-marigold-700" : "font-semibold text-red-700"}>
                        {r.status === "SKIPPED" ? `${t(`tkReason_${r.skipReason}` as Parameters<TFn>[0])}${r.skipNote ? `: ${r.skipNote}` : ""} · ${r.skippedBy ?? ""}` : t("tkNotDone")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          );
        })}
        <Link href="/dashboard" className="btn-secondary w-full text-center">{t("navDashboard")}</Link>
      </div>
    </div>
  );
}
