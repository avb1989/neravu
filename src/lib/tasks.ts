import "server-only";
import { db } from "./db";
import { addDays, diffDays, today } from "./dates";
import { syncRentCharges, tenantBalances } from "./ledger";
import { caretakerCash } from "./money";
import { periodFor } from "./upkeep";
import { dueAtFor, sortOpen, summarize, visibleKind, type TaskKind, type TaskSummary } from "./tasks-rules";

/**
 * The daily task list. Neravu looks at what is really going on (dues, cleaning, services, bills, complaints,
 * enquiries, cash held, move-outs) and makes one job for each. A job is never ticked by hand: it closes when the
 * evidence appears (a payment recorded, a photo of the cleaning, a bill attached, a complaint resolved...),
 * stamped with the real time and who did it. A job the caretaker really cannot do is skipped with a reason.
 */

type Params = Record<string, string | number | boolean>;
type Cand = { key: string; kind: TaskKind; ref: string | null; params: Params; priority: number; done: { at: Date; by: string | null } | null };

const dayStartOf = (asOf: Date) => new Date(asOf.getTime() - 5.5 * 3600_000);

async function candidates(ownerId: string, asOf: Date, dayStart: Date): Promise<Cand[]> {
  const out: Cand[] = [];
  await syncRentCharges(ownerId);
  const [balances, tenants, checklists, jobs, bills, depReqs, complaints, leads, held, moveOuts, paysToday, remindersToday, waiting, joiners, notices, bankWaiting] = await Promise.all([
    tenantBalances(ownerId),
    db.tenant.findMany({ where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true, name: true, lastRemindedAt: true } }),
    db.checklist.findMany({
      where: { ownerId, active: true, frequency: "DAILY" },
      select: { id: true, title: true, items: true, frequency: true },
    }),
    db.recurringJob.findMany({ where: { ownerId, active: true, everyDays: { gt: 0 }, nextDue: { lte: asOf } }, select: { id: true, title: true, nextDue: true } }),
    db.careEntry.findMany({ where: { ownerId, billState: "NEEDED" }, select: { id: true, title: true, amount: true, vendor: true }, orderBy: { at: "asc" }, take: 20 }),
    db.tenantRequest.findMany({ where: { ownerId, kind: "DEPOSIT", status: "PENDING" }, select: { id: true, tenantId: true, tenant: { select: { name: true } } } }),
    db.complaint.findMany({ where: { ownerId, status: { not: "CLOSED" } }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "asc" }, take: 30 }),
    db.lead.findMany({ where: { ownerId, status: "NEW" }, select: { id: true, name: true, phone: true }, orderBy: { createdAt: "asc" }, take: 30 }),
    caretakerCash(ownerId, asOf),
    db.tenant.findMany({ where: { ownerId, status: "NOTICE", moveOutDate: { lte: asOf } }, select: { id: true, name: true } }),
    // Payments dated today and entered today: an old payment typed in late is not evidence of today's work.
    db.payment.findMany({ where: { tenant: { ownerId }, amount: { gt: 0 }, paidOn: { gte: asOf }, createdAt: { gte: dayStart } }, select: { tenantId: true, createdAt: true, recordedByName: true }, orderBy: { createdAt: "asc" } }),
    db.reminderLog.findMany({ where: { ownerId, status: "SENT", kind: { not: "WELCOME" }, sentAt: { gte: dayStart } }, select: { tenantId: true, sentAt: true }, orderBy: { sentAt: "asc" } }),
    // Money waiting for the owner's check. A caretaker's cash is not here: it is confirmed at handover (the CASH job).
    db.payment.findMany({
      where: { tenant: { ownerId }, amount: { gt: 0 }, reconciledAt: null, NOT: { method: "CASH", recordedByStaffId: { not: null } } },
      select: { id: true, amount: true, tenant: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
      take: 30,
    }),
    db.joinRequest.findMany({ where: { ownerId, status: "PENDING", existing: false }, select: { id: true, name: true }, orderBy: { createdAt: "asc" }, take: 30 }),
    db.tenantRequest.findMany({ where: { ownerId, kind: "NOTICE", status: "PENDING" }, select: { id: true, date: true, tenant: { select: { name: true } } }, orderBy: { createdAt: "asc" }, take: 30 }),
    // UPI payments waiting for the bank check (the ones the bank check compares with a statement).
    db.payment.findMany({
      where: {
        tenant: { ownerId },
        amount: { gt: 0 },
        reconciledAt: null,
        method: "UPI",
        AND: [{ OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] }, { OR: [{ bankStatus: null }, { bankStatus: "AMOUNT_UNREAD" }, { bankStatus: "NO_UTR" }] }],
      },
      select: { paidOn: true, createdAt: true },
    }),
  ]);

  // Dues: remind or collect. Done by a payment today, a WhatsApp reminder (by hand or automatic), nothing else.
  for (const t of tenants) {
    const b = balances.get(t.id);
    if (!b || b.outstanding <= 0 || b.overdueDays <= 0) continue;
    const pay = paysToday.find((p) => p.tenantId === t.id);
    const auto = remindersToday.find((r) => r.tenantId === t.id);
    const done = pay ? { at: pay.createdAt, by: pay.recordedByName ?? null } : t.lastRemindedAt && t.lastRemindedAt >= dayStart ? { at: t.lastRemindedAt, by: null } : auto ? { at: auto.sentAt, by: "Neravu" } : null;
    out.push({ key: `remind:${t.id}`, kind: "REMIND", ref: t.id, params: { name: t.name, amt: b.outstanding, days: b.overdueDays }, priority: b.overdueDays >= 15 ? 1 : 2, done });
  }

  // Cleaning: every item ticked AND a photo of it. Ticks alone are not enough.
  if (checklists.length) {
    const period = periodFor("DAILY", asOf);
    const [runs, entries] = await Promise.all([
      db.checklistRun.findMany({ where: { checklistId: { in: checklists.map((c) => c.id) }, period }, select: { checklistId: true, doneItems: true, byName: true, updatedAt: true } }),
      db.careEntry.findMany({ where: { ownerId, kind: "HOUSEKEEPING", checklistId: { in: checklists.map((c) => c.id) }, period }, select: { checklistId: true, at: true, byName: true, _count: { select: { photos: true } } } }),
    ]);
    for (const c of checklists) {
      const run = runs.find((r) => r.checklistId === c.id);
      const ticked = c.items.filter((i) => run?.doneItems.includes(i)).length;
      const entry = entries.find((e) => e.checklistId === c.id);
      const photo = (entry?._count.photos ?? 0) > 0;
      const all = c.items.length > 0 && ticked >= c.items.length;
      const at = new Date(Math.max(run?.updatedAt.getTime() ?? 0, entry?.at.getTime() ?? 0));
      out.push({ key: `clean:${c.id}`, kind: "CLEAN", ref: c.id, params: { title: c.title, ticked, total: c.items.length, photo }, priority: 1, done: all && photo ? { at, by: run?.byName ?? entry?.byName ?? null } : null });
    }
  }

  for (const j of jobs) out.push({ key: `service:${j.id}`, kind: "SERVICE", ref: j.id, params: { title: j.title, late: Math.max(0, diffDays(asOf, j.nextDue)) }, priority: diffDays(asOf, j.nextDue) > 0 ? 1 : 2, done: null });
  for (const e of bills) out.push({ key: `bill:${e.id}`, kind: "BILL", ref: e.id, params: { title: e.title, amt: e.amount ?? 0, vendor: e.vendor ?? "" }, priority: 2, done: null });
  for (const r of depReqs) out.push({ key: `deposit:${r.id}`, kind: "DEPOSIT", ref: r.id, params: { name: r.tenant.name, tenantId: r.tenantId }, priority: 1, done: null });
  for (const c of complaints) {
    const hours = Math.floor((Date.now() - c.createdAt.getTime()) / 3600_000);
    out.push({ key: `complaint:${c.id}`, kind: "COMPLAINT", ref: c.id, params: { title: c.title, hours }, priority: hours >= 48 ? 1 : 2, done: null });
  }
  for (const l of leads) out.push({ key: `lead:${l.id}`, kind: "LEAD", ref: l.id, params: { name: l.name, phone: l.phone }, priority: 3, done: null });
  for (const h of held) out.push({ key: `cash:${h.staffId}`, kind: "CASH", ref: h.staffId, params: { name: h.name, amt: h.amount, days: h.oldestDays }, priority: h.oldestDays >= 3 ? 1 : 2, done: null });
  for (const m of moveOuts) out.push({ key: `moveout:${m.id}`, kind: "MOVEOUT", ref: m.id, params: { name: m.name }, priority: 1, done: null });
  for (const p of waiting) out.push({ key: `confirm:${p.id}`, kind: "CONFIRM", ref: String(p.id), params: { name: p.tenant.name, amt: p.amount }, priority: 2, done: null });
  if (bankWaiting.length) {
    const oldest = bankWaiting.reduce((a, p) => (p.paidOn < a ? p.paidOn : a), bankWaiting[0].paidOn);
    const oldDays = Math.floor((Date.now() - Math.min(...bankWaiting.map((p) => p.createdAt.getTime()))) / 86_400_000);
    out.push({ key: "bank", kind: "BANK", ref: null, params: { n: bankWaiting.length, date: oldest.toISOString().slice(0, 10) }, priority: oldDays >= 3 ? 1 : 2, done: null });
  }
  for (const j of joiners) out.push({ key: `joiner:${j.id}`, kind: "JOINER", ref: j.id, params: { name: j.name }, priority: 2, done: null });
  // A bill the PG pays again and again that is due soon (within its own reminder days) or late. It closes when the bill is marked paid.
  const dueBills = await db.bill.findMany({ where: { ownerId, status: "ACTIVE", nextDue: { lte: addDays(asOf, 60) } }, select: { id: true, name: true, amount: true, nextDue: true, remindDays: true } });
  for (const b of dueBills) {
    const days = diffDays(b.nextDue, asOf);
    if (days > b.remindDays) continue;
    out.push({ key: `billdue:${b.id}:${b.nextDue.toISOString().slice(0, 10)}`, kind: "BILLDUE", ref: b.id, params: { name: b.name, amt: b.amount, days, date: b.nextDue.toISOString().slice(0, 10) }, priority: days < 0 ? 1 : 2, done: null });
  }
  for (const n of notices) out.push({ key: `notice:${n.id}`, kind: "NOTICE", ref: n.id, params: { name: n.tenant.name, date: n.date ? n.date.toISOString().slice(0, 10) : "" }, priority: 2, done: null });
  return out;
}

/** A job that is no longer needed: find who did what to close it, if the books show it. */
async function whoClosed(ownerId: string, task: { kind: string; ref: string | null; params: unknown }, dayStart: Date, asOf: Date): Promise<{ at: Date; by: string | null }> {
  const p = (task.params ?? {}) as Params;
  if (task.kind === "REMIND" && task.ref) {
    const pay = await db.payment.findFirst({ where: { tenantId: task.ref, amount: { gt: 0 }, paidOn: { gte: asOf }, createdAt: { gte: dayStart } }, orderBy: { createdAt: "asc" }, select: { createdAt: true, recordedByName: true } });
    if (pay) return { at: pay.createdAt, by: pay.recordedByName };
  }
  if (task.kind === "DEPOSIT" && typeof p.tenantId === "string") {
    const pay = await db.payment.findFirst({ where: { tenantId: p.tenantId, method: "REFUND", createdAt: { gte: dayStart } }, orderBy: { createdAt: "desc" }, select: { createdAt: true, recordedByName: true } });
    if (pay) return { at: pay.createdAt, by: pay.recordedByName };
  }
  if (task.kind === "SERVICE" && task.ref) {
    const e = await db.careEntry.findFirst({ where: { ownerId, jobId: task.ref, kind: "SERVICE", at: { gte: dayStart } }, orderBy: { at: "desc" }, select: { at: true, byName: true } });
    if (e) return { at: e.at, by: e.byName };
  }
  if (task.kind === "CONFIRM" && task.ref) {
    const pay = await db.payment.findUnique({ where: { id: Number(task.ref) }, select: { reconciledAt: true, reconciledBy: true } });
    // Confirmed: when and how (owner, bank check, bank email). Gone: the owner tapped "Not received".
    if (pay?.reconciledAt) return { at: pay.reconciledAt, by: pay.reconciledBy };
  }
  if (task.kind === "BILLDUE" && task.ref) {
    const e = await db.expense.findFirst({ where: { ownerId, billId: task.ref, createdAt: { gte: dayStart } }, orderBy: { createdAt: "desc" }, select: { createdAt: true, addedByName: true } });
    if (e) return { at: e.createdAt, by: e.addedByName };
  }
  if (task.kind === "BILL" && task.ref) {
    const e = await db.careEntry.findFirst({ where: { id: task.ref }, select: { byName: true } });
    return { at: new Date(), by: e?.byName ?? null };
  }
  return { at: new Date(), by: null };
}

/** Make today's list: add what is new, close what the evidence shows is done. Safe to call as often as you like. */
export async function syncTasks(ownerId: string, asOf: Date = today(), now: Date = new Date()) {
  const dayStart = dayStartOf(asOf);
  const cands = await candidates(ownerId, asOf, dayStart);
  const candByKey = new Map(cands.map((c) => [c.key, c]));
  const existing = await db.dayTask.findMany({ where: { ownerId, day: asOf } });
  const have = new Set(existing.map((e) => e.key));
  const fresh = cands.filter((c) => !have.has(c.key));
  if (fresh.length) {
    // Anything left undone yesterday comes back, due first thing, and is marked as carried over.
    const left = new Set((await db.dayTask.findMany({ where: { ownerId, day: addDays(asOf, -1), status: { not: "DONE" } }, select: { key: true } })).map((y) => y.key));
    await db.dayTask.createMany({
      data: fresh.map((c) => {
        const carried = left.has(c.key);
        const normal = dueAtFor(c.kind, asOf);
        // Made after its time (a complaint at 5 PM): give two hours instead of being late from the start.
        const dueAt = carried ? new Date(asOf.getTime() + 9 * 3600_000 - 5.5 * 3600_000) : normal < now ? new Date(now.getTime() + 2 * 3600_000) : normal;
        return { ownerId, day: asOf, key: c.key, kind: c.kind, ref: c.ref, params: c.params, priority: c.priority, dueAt, carried };
      }),
      skipDuplicates: true,
    });
  }
  const rows = await db.dayTask.findMany({ where: { ownerId, day: asOf } });
  for (const r of rows) {
    if (r.status === "DONE") continue;
    const c = candByKey.get(r.key);
    if (c) {
      if (c.done) await db.dayTask.update({ where: { id: r.id }, data: { status: "DONE", doneAt: c.done.at, doneBy: c.done.by, params: c.params } });
      else if (JSON.stringify(r.params) !== JSON.stringify(c.params)) await db.dayTask.update({ where: { id: r.id }, data: { params: c.params } });
    } else {
      const w = await whoClosed(ownerId, r, dayStart, asOf);
      await db.dayTask.update({ where: { id: r.id }, data: { status: "DONE", doneAt: w.at, doneBy: w.by } });
    }
  }
  return db.dayTask.findMany({ where: { ownerId, day: asOf } });
}

export type TaskRow = Awaited<ReturnType<typeof syncTasks>>[number];

/** Today's list, ready to show: what to do (in the order to do it), what is done, and the day in numbers. */
export async function taskBoard(ownerId: string, asOf: Date = today(), now: Date = new Date(), opts: { staff?: boolean; finance?: boolean } = {}) {
  // A caretaker does not see (or count) the jobs only the owner can do, nor the bank check (that is for the owner and the finance role).
  const who = { staff: !!opts.staff, finance: !!opts.finance };
  const rows = (await syncTasks(ownerId, asOf, now)).filter((r) => visibleKind(r.kind, who));
  const open = sortOpen(rows.filter((r) => r.status === "OPEN"), now);
  const skipped = rows.filter((r) => r.status === "SKIPPED");
  const done = rows.filter((r) => r.status === "DONE").sort((a, b) => (b.doneAt?.getTime() ?? 0) - (a.doneAt?.getTime() ?? 0));
  return { open, skipped, done, summary: summarize(rows, now) as TaskSummary, all: rows };
}
