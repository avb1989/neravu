import { describe, expect, it } from "vitest";
import { assignMonthlyCodes, paiseOf, pickPayCode, taggedAmount, taggedRupees } from "./paycode";

describe("pay codes", () => {
  it("picks the lowest free code", () => {
    expect(pickPayCode([])).toBe(1);
    expect(pickPayCode([1, 2, null, 4])).toBe(3);
    expect(pickPayCode(Array.from({ length: 99 }, (_, i) => i + 1))).toBeNull();
  });
  it("formats the tagged amount", () => {
    expect(taggedAmount(8500, 37)).toBe("8500.37");
    expect(taggedAmount(8500, 5)).toBe("8500.05");
    expect(taggedAmount(8500, null)).toBe("8500.00");
    expect(taggedRupees(18500, 7)).toBe("₹18,500.07");
  });

  it("a new code every month, never shared in a month", () => {
    const ts = Array.from({ length: 60 }, (_, i) => ({ id: `t${i}`, rent: 7000, prev: (i % 99) + 1 }));
    const m = assignMonthlyCodes(ts);
    expect(new Set(m.values()).size).toBe(60);
    for (const t of ts) expect(m.get(t.id)).not.toBe(t.prev);
  });
  it("codes already kept this month are not handed out again", () => {
    const m = assignMonthlyCodes([{ id: "a", rent: 8000, prev: null }], Array.from({ length: 98 }, (_, i) => ({ rent: 8000, code: i + 1 })));
    expect(m.get("a")).toBe(99);
  });
  it("more than 99 people: a code is shared only by people with a different rent", () => {
    const ts = Array.from({ length: 120 }, (_, i) => ({ id: `t${i}`, rent: 5000 + (i % 3) * 1000, prev: null }));
    const m = assignMonthlyCodes(ts);
    const seen = new Set<string>();
    for (const t of ts) {
      const k = `${t.rent}:${m.get(t.id)}`;
      expect(seen.has(k)).toBe(false);
      seen.add(k);
    }
  });
  it("reads the paise of an amount without float noise", () => {
    expect(paiseOf(7000.09)).toBe(9);
    expect(paiseOf(8500.37)).toBe(37);
    expect(paiseOf(8500)).toBe(0);
    expect(paiseOf(1234.1)).toBe(10);
  });
});
