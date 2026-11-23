import { describe, expect, it } from "vitest";
import { buildMoneyWatch, emptyBedLoss, type WatchInput } from "./money-watch";

const none: WatchInput = { repairs: [], overDeposit: { count: 0, amount: 0 }, leftDues: { count: 0, amount: 0 }, caretaker: [], emptyBeds: { count: 0, lostSoFar: 0 }, discounts: { count: 0, perMonth: 0 } };

describe("buildMoneyWatch", () => {
  it("shows nothing when nothing needs a decision", () => {
    expect(buildMoneyWatch(none)).toEqual([]);
  });
  it("puts money you may lose first, then leaks, then money on the table, biggest first", () => {
    const rows = buildMoneyWatch({
      ...none,
      overDeposit: { count: 2, amount: 20000 },
      leftDues: { count: 1, amount: 8500 },
      caretaker: [{ name: "Ramesh", amount: 4200, oldestDays: 9 }],
      emptyBeds: { count: 3, lostSoFar: 18000 },
      discounts: { count: 2, perMonth: 1500 },
    });
    expect(rows.map((r) => r.id)).toEqual(["overDeposit", "leftDues", "emptyBeds", "caretaker", "discounts"]);
  });
  it("ignores cash handed over recently", () => {
    expect(buildMoneyWatch({ ...none, caretaker: [{ name: "Ramesh", amount: 4200, oldestDays: 2 }] })).toEqual([]);
  });
  it("adds up the cash of every caretaker and names the one holding most", () => {
    const [r] = buildMoneyWatch({ ...none, caretaker: [{ name: "A", amount: 1000, oldestDays: 7 }, { name: "B", amount: 3000, oldestDays: 6 }] });
    expect(r.amount).toBe(4000);
    expect(r.title.vars.name).toBe("B");
    expect(r.title.vars.days).toBe(7);
  });
  it("carries appliance rows from the repair watch", () => {
    const [r] = buildMoneyWatch({ ...none, repairs: [{ item: "AC", propertyId: "p", propertyName: "PG", room: "101", repairs: 3, spent: 11500, estimated: false, price: 38000, pct: 30, level: "watch", recent: 3 }] });
    expect(r).toMatchObject({ group: "lose", amount: 11500, item: "AC", advice: "mwRepairWatch" });
  });
});

describe("emptyBedLoss", () => {
  it("counts only beds empty long enough, for the days they were empty", () => {
    expect(emptyBedLoss([{ rent: 9000, vacantDays: 30 }, { rent: 6000, vacantDays: 10 }, { rent: 7500, vacantDays: 60 }])).toEqual({ count: 2, lostSoFar: 24000 });
  });
});
