import { describe, expect, it } from "vitest";
import { periodsBetween, revenueMonth } from "./revenue";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
describe("rent counts in the month it is for", () => {
  it("rent counts in its billing month, however late it falls due or is paid", () => {
    expect(revenueMonth({ type: "RENT", period: "2026-01", dueDate: d("2026-02-10") }).toISOString().slice(0, 7)).toBe("2026-01");
    expect(revenueMonth({ type: "RENT", period: "2026-11", dueDate: d("2026-11-05") }).toISOString().slice(0, 7)).toBe("2026-11");
  });
  it("any other charge counts in the month it falls due", () => {
    expect(revenueMonth({ type: "ELECTRICITY", period: "2026-10", dueDate: d("2026-11-03") }).toISOString().slice(0, 7)).toBe("2026-11");
    expect(revenueMonth({ type: "RENT", period: null, dueDate: d("2026-03-20") }).toISOString().slice(0, 7)).toBe("2026-03");
  });
  it("lists the months in a window", () => {
    expect(periodsBetween(d("2026-09-01"), d("2026-12-01"))).toEqual(["2026-09", "2026-10", "2026-11"]);
    expect(periodsBetween(d("2026-12-01"), d("2026-12-01"))).toEqual([]);
  });
});
