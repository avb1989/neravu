import { describe, expect, it } from "vitest";
import { everyText, firstDue, scheduled, thingIcon, THING_TYPES } from "./things";
import { parseDateInput } from "./dates";

const d = (s: string) => parseDateInput(s)!;
describe("things", () => {
  it("first due date from a rough last-done answer", () => {
    const today = d("2026-11-07");
    expect(firstDue(120, "month", today)).toEqual(d("2027-02-20")); // 105 days from now
    expect(firstDue(90, "quarter", today)).toEqual(d("2026-12-07")); // 30 days from now
    expect(firstDue(60, "longer", today)).toEqual(today); // overdue -> due today, not "late"
    expect(firstDue(30, "quarter", today)).toEqual(today);
    expect(firstDue(365, "unsure", today)).toEqual(d("2026-11-14"));
  });
  it("plain wording for the gap", () => {
    expect(everyText(90)).toEqual({ unit: "month", n: 3 });
    expect(everyText(365)).toEqual({ unit: "year", n: 1 });
    expect(everyText(14)).toEqual({ unit: "week", n: 2 });
    expect(everyText(45)).toEqual({ unit: "day", n: 45 });
    expect(everyText(0).unit).toBe("none");
  });
  it("machines without a schedule are not scheduled; icons fall back by area", () => {
    expect(scheduled({ everyDays: 0 })).toBe(false);
    expect(thingIcon({ kind: "RO", category: "WATER" })).toBe("💧");
    expect(thingIcon({ kind: null, category: "SAFETY" })).toBe("🧯");
    expect(new Set(THING_TYPES.map((t) => t.key)).size).toBe(THING_TYPES.length);
  });
});
