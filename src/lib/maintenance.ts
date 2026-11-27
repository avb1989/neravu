import "server-only";
import { db } from "./db";
import { addDays, today } from "./dates";
import { assetAlerts, periodFor } from "./upkeep";

/**
 * Everything "To do" in Maintenance, worked out once for the Maintenance page and the home page's
 * one-line summary: problems still open, things late or due today, today's cleaning, the next 7 days,
 * and (for the owner) warranties and service contracts to renew.
 */
export async function maintenanceState(ownerId: string, asOf = today()) {
  const [things, checklists, problemEntries] = await Promise.all([
    db.recurringJob.findMany({ where: { ownerId, active: true }, orderBy: { nextDue: "asc" } }),
    db.checklist.findMany({ where: { ownerId, active: true }, orderBy: { createdAt: "asc" }, include: { runs: { where: { period: { gte: addDays(asOf, -6) } } } } }),
    db.careEntry.findMany({
      where: { ownerId, kind: "PROBLEM", complaintId: { not: null } },
      orderBy: { at: "desc" },
      take: 50,
      select: { id: true, title: true, byName: true, at: true, complaintId: true, _count: { select: { photos: true } } },
    }),
  ]);
  const open = problemEntries.length
    ? new Set(
        (await db.complaint.findMany({ where: { ownerId, id: { in: problemEntries.map((p) => p.complaintId!) }, status: { not: "CLOSED" } }, select: { id: true } })).map(
          (c) => c.id,
        ),
      )
    : new Set<string>();
  const problems = problemEntries.filter((p) => open.has(p.complaintId!));
  const scheduled = things.filter((j) => j.everyDays > 0);
  const due = scheduled.filter((j) => j.nextDue <= asOf);
  const soon = scheduled.filter((j) => j.nextDue > asOf && j.nextDue <= addDays(asOf, 7));
  const renew = things.flatMap((j) => assetAlerts(j, asOf).map((a) => ({ thing: j, ...a })));
  // Which lists already have their photo for today (or this week).
  const roundEntries = checklists.length
    ? await db.careEntry.findMany({ where: { ownerId, kind: "HOUSEKEEPING", OR: checklists.map((c) => ({ checklistId: c.id, period: periodFor(c.frequency, asOf) })) }, select: { checklistId: true, _count: { select: { photos: true } } } })
    : [];
  const cleaning = checklists
    .filter((c) => c.items.length > 0)
    .map((c) => {
      const period = periodFor(c.frequency, asOf);
      const run = c.runs.find((r) => r.period.getTime() === period.getTime());
      const done = (run?.doneItems ?? []).filter((i) => c.items.includes(i));
      const hasPhoto = (roundEntries.find((e) => e.checklistId === c.id)?._count.photos ?? 0) > 0;
      return { checklist: c, done, total: c.items.length, hasPhoto };
    })
    // Daily lists always; weekly ones only while not finished this week.
    .filter((x) => x.checklist.frequency === "DAILY" || x.done.length < x.total || !x.hasPhoto);
  const ckDone = cleaning.reduce((n, x) => n + x.done.length, 0);
  const ckTotal = cleaning.reduce((n, x) => n + x.total, 0);
  return { things, checklists, problems, due, soon, renew, cleaning, ckDone, ckTotal };
}

export type MaintenanceState = Awaited<ReturnType<typeof maintenanceState>>;
