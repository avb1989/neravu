import { describe, expect, it } from "vitest";
import { dueAtFor, hoursLate, isSkipReason, sortOpen, summarize, taskState } from "./tasks-rules";

const day = new Date("2026-11-08T00:00:00Z");
const t = (o: Partial<Parameters<typeof taskState>[0]> = {}) => ({ status: "OPEN", dueAt: new Date("2026-11-08T08:00:00Z"), doneAt: null, priority: 2, ...o });

describe("daily task rules", () => {
  it("due times are IST hours on the day", () => {
    expect(dueAtFor("CLEAN", day).toISOString()).toBe("2026-11-08T04:30:00.000Z"); // 10:00 IST
    expect(dueAtFor("CASH", day).toISOString()).toBe("2026-11-08T13:30:00.000Z"); // 19:00 IST
  });
  it("states: open, late, done on time, done late, skipped", () => {
    const due = new Date("2026-11-08T08:00:00Z");
    expect(taskState(t(), new Date("2026-11-08T07:00:00Z"))).toBe("open");
    expect(taskState(t(), new Date("2026-11-08T09:00:00Z"))).toBe("late");
    expect(taskState(t({ status: "DONE", doneAt: new Date(due.getTime() - 1000) }), due)).toBe("done");
    expect(taskState(t({ status: "DONE", doneAt: new Date(due.getTime() + 1000) }), due)).toBe("doneLate");
    expect(taskState(t({ status: "SKIPPED" }), due)).toBe("skipped");
  });
  it("late jobs come first, then priority, then time", () => {
    const now = new Date("2026-11-08T09:00:00Z");
    const a = t({ dueAt: new Date("2026-11-08T12:00:00Z"), priority: 1 }); // not late, P1
    const b = t({ dueAt: new Date("2026-11-08T08:00:00Z"), priority: 3 }); // late, P3
    const c = t({ dueAt: new Date("2026-11-08T07:00:00Z"), priority: 2 }); // late, P2
    expect(sortOpen([a, b, c], now)).toEqual([c, b, a]);
  });
  it("summary counts the day", () => {
    const now = new Date("2026-11-08T12:00:00Z");
    const due = new Date("2026-11-08T08:00:00Z");
    const s = summarize([t({ status: "DONE", doneAt: new Date("2026-11-08T07:00:00Z") }), t({ status: "DONE", doneAt: new Date("2026-11-08T10:00:00Z") }), t({ status: "SKIPPED" }), t({ dueAt: due }), t({ dueAt: new Date("2026-11-08T18:00:00Z") })], now);
    expect(s).toMatchObject({ total: 5, done: 2, onTime: 1, late: 1, skipped: 1, open: 2, missed: 1, pct: 40 });
    expect(summarize([], now).pct).toBe(100);
  });
  it("skip reasons are a fixed list; hours late never negative", () => {
    expect(isSkipReason("NO_ANSWER")).toBe(true);
    expect(isSkipReason("lazy")).toBe(false);
    expect(hoursLate(new Date("2026-11-08T08:00:00Z"), new Date("2026-11-08T10:30:00Z"))).toBe(2);
    expect(hoursLate(new Date("2026-11-08T08:00:00Z"), new Date("2026-11-08T07:00:00Z"))).toBe(0);
  });
});

import { visibleKind } from "./tasks-rules";
describe("who sees which job", () => {
  it("the owner sees everything", () => {
    for (const k of ["CONFIRM", "JOINER", "NOTICE", "BANK", "CLEAN"]) expect(visibleKind(k, { staff: false, finance: false })).toBe(true);
  });
  it("a caretaker sees neither the owner-only jobs nor the bank check", () => {
    expect(visibleKind("CLEAN", { staff: true, finance: false })).toBe(true);
    for (const k of ["CONFIRM", "JOINER", "NOTICE", "BANK"]) expect(visibleKind(k, { staff: true, finance: false })).toBe(false);
  });
  it("finance staff see the bank check but not the other owner-only jobs", () => {
    expect(visibleKind("BANK", { staff: true, finance: true })).toBe(true);
    for (const k of ["CONFIRM", "JOINER", "NOTICE"]) expect(visibleKind(k, { staff: true, finance: true })).toBe(false);
  });
});
