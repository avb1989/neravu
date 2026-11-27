// The rules of the daily task list. No database here, so they are easy to test.

export const TASK_KINDS = ["REMIND", "CLEAN", "SERVICE", "BILL", "DEPOSIT", "COMPLAINT", "LEAD", "CASH", "MOVEOUT", "CONFIRM", "JOINER", "NOTICE", "BANK", "BILLDUE"] as const;

/** Jobs only the owner can do (confirm money, add a joiner, accept a notice): not shown to or counted for caretakers. */
export const OWNER_ONLY_KINDS: readonly string[] = ["CONFIRM", "JOINER", "NOTICE"];
/** The bank check job: for the owner and for staff whose role can do the bank check (accountant, co-owner), not for caretakers. */
export const FINANCE_KINDS: readonly string[] = ["BANK", "BILLDUE"];
export type TaskKind = (typeof TASK_KINDS)[number];

/** Can this person see this kind of job? Caretakers (staff without the finance role) never see owner-only or bank check jobs. */
export const visibleKind = (kind: string, who: { staff: boolean; finance: boolean }): boolean =>
  !who.staff || (!OWNER_ONLY_KINDS.includes(kind) && (!FINANCE_KINDS.includes(kind) || who.finance));

/**
 * Jobs that are known from the start of the day (the cleaning round, a service that is due, a rent reminder, a bill to pay). They keep their real time, so
 * one found only at 6 PM shows as late. Jobs that come up during the day (a complaint at 5 PM) get two hours instead of being late from the start.
 */
export const SCHEDULED_KINDS: readonly string[] = ["CLEAN", "SERVICE", "REMIND", "MOVEOUT", "BILLDUE"];

/** When each kind of job should be done by (hour of the day in India). Cleaning is a morning job; the rest follow. */
export const DUE_HOUR: Record<TaskKind, number> = { CLEAN: 10, BILL: 12, REMIND: 13, LEAD: 14, DEPOSIT: 15, SERVICE: 17, MOVEOUT: 17, COMPLAINT: 18, CASH: 19, CONFIRM: 12, JOINER: 13, NOTICE: 16, BANK: 12, BILLDUE: 11 };

/** The instant a task is due: `hour` IST on the calendar `day` (UTC midnight of the IST date). */
export const dueAtFor = (kind: TaskKind, day: Date): Date => new Date(day.getTime() + DUE_HOUR[kind] * 3600_000 - 5.5 * 3600_000);

/** Why a caretaker could not do a job today. Always one of these, so the owner reads a reason, never silence. */
export const SKIP_REASONS = ["TENANT_AWAY", "NO_ANSWER", "NEED_VENDOR", "WAITING_OWNER", "OTHER"] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];
export const isSkipReason = (v: unknown): v is SkipReason => (SKIP_REASONS as readonly string[]).includes(String(v));

export type TaskLite = { status: string; dueAt: Date; doneAt: Date | null; priority: number; carried?: boolean };
export type TaskState = "done" | "doneLate" | "skipped" | "late" | "open";

/** Where a task stands right now. "late" means still open after its time. */
export function taskState(t: TaskLite, now: Date): TaskState {
  if (t.status === "DONE") return t.doneAt && t.doneAt > t.dueAt ? "doneLate" : "done";
  if (t.status === "SKIPPED") return "skipped";
  return now > t.dueAt ? "late" : "open";
}

/** What to do first: late jobs, then by priority, carried-over ones before new, then by time due. */
export function sortOpen<T extends TaskLite>(tasks: T[], now: Date): T[] {
  const rank = (t: T) => (taskState(t, now) === "late" ? 0 : 1);
  return [...tasks].sort((a, b) => rank(a) - rank(b) || a.priority - b.priority || Number(!!b.carried) - Number(!!a.carried) || a.dueAt.getTime() - b.dueAt.getTime());
}

export type TaskSummary = { total: number; done: number; onTime: number; late: number; skipped: number; open: number; missed: number; pct: number };

/** The day in numbers. `missed` is open after its time; `late` is done, but after its time. */
export function summarize(tasks: TaskLite[], now: Date): TaskSummary {
  const states = tasks.map((t) => taskState(t, now));
  const n = (s: TaskState) => states.filter((x) => x === s).length;
  const done = n("done") + n("doneLate");
  return { total: tasks.length, done, onTime: n("done"), late: n("doneLate"), skipped: n("skipped"), open: n("open") + n("late"), missed: n("late"), pct: tasks.length ? Math.round((done / tasks.length) * 100) : 100 };
}

/** Whole hours a job is late by (0 when not late). */
export const hoursLate = (dueAt: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - dueAt.getTime()) / 3600_000));
