import { describe, expect, it } from "vitest";
import { agreementPending, asNoticeDays, earliestMoveOut } from "./notice";

describe("notice period", () => {
  it("accepts whole days from 1 to 90 only", () => {
    expect(asNoticeDays("30")).toBe(30);
    expect(asNoticeDays(15)).toBe(15);
    expect(asNoticeDays("1")).toBe(1);
    expect(asNoticeDays("90")).toBe(90);
    for (const bad of ["0", "91", "-5", "12.5", "", "abc", null, undefined]) expect(asNoticeDays(bad)).toBeNull();
  });
  it("earliest move-out is today plus the notice days", () => {
    const from = new Date("2026-11-19T00:00:00Z");
    expect(earliestMoveOut(30, from).toISOString().slice(0, 10)).toBe("2026-12-19");
    expect(earliestMoveOut(15, from).toISOString().slice(0, 10)).toBe("2026-12-04");
  });
  it("the agreement waits for a tenant only when they last agreed to a different number", () => {
    expect(agreementPending(null, 15)).toBe(false);
    expect(agreementPending(30, 15)).toBe(true);
    expect(agreementPending(15, 15)).toBe(false);
    expect(agreementPending(30, 30)).toBe(false);
  });
});
