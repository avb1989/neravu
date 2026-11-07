import { describe, expect, it } from "vitest";
import { depositPortions, splitByWeight, unpaidByCharge, ageDays, bedDays, cashDifference, costPerHead, expectedCash, isCashRefund, perDay, vacancyCost } from "./money-calc";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("money-calc", () => {
  it("expected cash = counted + in - out", () => {
    expect(expectedCash(5000, 12000, 3500)).toBe(13500);
    expect(expectedCash(0, 0, 400)).toBe(-400);
  });
  it("difference is counted minus expected", () => {
    expect(cashDifference(13000, 13500)).toBe(-500);
    expect(cashDifference(13500, 13500)).toBe(0);
  });
  it("vacancy cost adds the rent of each empty bed", () => {
    expect(vacancyCost([6500, 6500, 12000])).toBe(25000);
    expect(vacancyCost([])).toBe(0);
    expect(perDay(25000)).toBe(833);
  });
  it("cash refunds are those paid in cash or with no mode noted", () => {
    expect(isCashRefund({ method: "REFUND", reference: "CASH" })).toBe(true);
    expect(isCashRefund({ method: "REFUND", reference: null })).toBe(true);
    expect(isCashRefund({ method: "REFUND", reference: "UPI" })).toBe(false);
    expect(isCashRefund({ method: "CASH", reference: null })).toBe(false);
  });
  it("counts bed days inside a month", () => {
    const from = d("2026-11-01");
    const to = d("2026-11-11"); // up to and including the 10th
    expect(bedDays({ moveIn: d("2026-01-01"), moveOut: null, status: "ACTIVE" }, from, to)).toBe(10);
    expect(bedDays({ moveIn: d("2026-11-05"), moveOut: null, status: "ACTIVE" }, from, to)).toBe(6);
    expect(bedDays({ moveIn: d("2026-01-01"), moveOut: d("2026-11-04"), status: "MOVED_OUT" }, from, to)).toBe(3);
    expect(bedDays({ moveIn: d("2026-01-01"), moveOut: d("2026-10-20"), status: "MOVED_OUT" }, from, to)).toBe(0);
    expect(bedDays({ moveIn: d("2026-01-01"), moveOut: d("2026-11-30"), status: "NOTICE" }, from, to)).toBe(10);
    expect(bedDays({ moveIn: d("2026-11-20"), moveOut: null, status: "ACTIVE" }, from, to)).toBe(0);
  });
  it("food per head divides by bed days", () => {
    expect(costPerHead(9000, 300)).toBe(30);
    expect(costPerHead(100, 0)).toBe(0);
  });
  it("age in days never goes negative", () => {
    expect(ageDays(d("2026-11-01"), d("2026-11-07"))).toBe(6);
    expect(ageDays(d("2026-11-09"), d("2026-11-07"))).toBe(0);
  });
  it("unpaid charges: oldest first, and they add up to what is owed", () => {
    const ch = [
      { amount: 8000, dueDate: d("2026-09-05") },
      { amount: 8000, dueDate: d("2026-10-05") },
      { amount: 16000, dueDate: d("2026-08-01") },
    ];
    const u = unpaidByCharge(ch, 20000);
    expect(u.map((x) => x.unpaid)).toEqual([4000, 8000]);
    expect(u.reduce((s, x) => s + x.unpaid, 0)).toBe(32000 - 20000);
    expect(unpaidByCharge(ch, 99999)).toEqual([]);
  });
  it("splits money by weight with nothing lost", () => {
    expect(splitByWeight(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(splitByWeight(500, [0, 2, 3]).reduce((s, x) => s + x, 0)).toBe(500);
    expect(splitByWeight(500, [0, 0])).toEqual([0, 0]);
  });
  it("finds the deposit part of payments (oldest charge first), so it is not counted as earnings", () => {
    const charges = [
      { type: "DEPOSIT", amount: 16000, dueDate: d("2026-08-01") },
      { type: "RENT", amount: 8000, dueDate: d("2026-08-01") },
      { type: "RENT", amount: 8000, dueDate: d("2026-09-01") },
    ];
    const pays = [
      { id: 1, amount: 24000, paidOn: d("2026-08-01") },
      { id: 2, amount: 8000, paidOn: d("2026-09-02") },
    ];
    const m = depositPortions(charges, pays);
    expect(m.get(1)).toBe(16000);
    expect(m.get(2)).toBe(0);
    expect(depositPortions(charges, [{ id: 3, amount: 10000, paidOn: d("2026-08-01") }]).get(3)).toBe(10000);
  });
});
