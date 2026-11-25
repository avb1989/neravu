import { describe, expect, it } from "vitest";
import { emptyBedTip, repairsAhead, jobRisk, jobTip, levelOf, moneyBoxes, overDepositTip, rankTips, repairTip, scoreFactors } from "./tips";

describe("scoring", () => {
  it("is mostly the weighted average, but one very high factor lifts it", () => {
    const flat = scoreFactors([{ key: "money", n: 1, note: { key: "x" } }, { key: "people", n: 1, note: { key: "x" } }]);
    const risky = scoreFactors([{ key: "money", n: 1, note: { key: "x" } }, { key: "risk", n: 4, note: { key: "x" } }, { key: "people", n: 4, note: { key: "x" } }]);
    expect(flat).toBeLessThan(0.45);
    expect(levelOf(risky)).toBe("BIG");
  });
  it("sizes money against a month's rent", () => {
    expect(moneyBoxes(500, 100000)).toBe(1);
    expect(moneyBoxes(3500, 100000)).toBe(2);
    expect(moneyBoxes(7000, 100000)).toBe(3);
    expect(moneyBoxes(15000, 100000)).toBe(4);
  });
});

describe("overDepositTip", () => {
  const base = { id: "t1", name: "Imran Sheikh", owed: 17000, deposit: 4500, monthlyRent: 8500, noticeInDays: null, pgMonthlyRent: 150000, tenants: 11 };
  it("speaks when a tenant owes much more than the deposit, and uses the first name", () => {
    const t = overDepositTip(base)!;
    expect(t.kind).toBe("in");
    expect(t.amount).toEqual({ money: 12500 });
    expect(t.head.vars?.name).toBe("Imran");
  });
  it("is bigger when a notice is about to end", () => {
    expect(overDepositTip({ ...base, noticeInDays: 5 })!.score).toBeGreaterThan(overDepositTip(base)!.score);
  });
  it("stays quiet for a small gap", () => {
    expect(overDepositTip({ ...base, owed: 5000 })).toBeNull();
  });
});

describe("emptyBedTip", () => {
  const base = { id: "b1", room: "201", sharing: 1, days: 41, rent: 13000, totalBeds: 8, pgMonthlyRent: 150000, typicalGapDays: null };
  it("works out the rent lost so far and carries no names", () => {
    const t = emptyBedTip(base)!;
    expect(t.amount).toEqual({ money: 17767 });
    expect(JSON.stringify(t.share)).not.toContain("201");
  });
  it("adds a pattern factor only when others fill much faster", () => {
    expect(emptyBedTip(base)!.factors.some((f) => f.key === "pattern")).toBe(false);
    expect(emptyBedTip({ ...base, typicalGapDays: 9 })!.factors.some((f) => f.key === "pattern")).toBe(true);
  });
  it("ignores a bed that has only just become empty", () => {
    expect(emptyBedTip({ ...base, days: 6 })).toBeNull();
  });
});

describe("jobTip", () => {
  it("rates a water tank by health risk, not by its small bill", () => {
    expect(jobRisk("Clean the water tank")).toBe(4);
    expect(jobRisk("Paint the gate")).toBe(1);
    const t = jobTip({ id: "j", title: "Clean the water tank", overdueDays: 70, everyDays: 90, cost: null, people: 22, risk: 4, pgMonthlyRent: 150000 })!;
    expect(t.level).toBe("BIG");
    expect(jobTip({ id: "j", title: "x", overdueDays: 5, everyDays: 90, cost: null, people: 22, risk: 4, pgMonthlyRent: 150000 })).toBeNull();
  });
});

describe("repairTip and ranking", () => {
  it("builds from the repair watch and ranks the strongest first", () => {
    const r = repairTip({ item: "AC", room: "101", repairs: 3, spent: 11500, price: 38000, pct: 30, recent: 2, level: "watch", people: 2, sharedBy: false });
    const o = overDepositTip({ id: "t", name: "A B", owed: 20000, deposit: 4500, monthlyRent: 9000, noticeInDays: 3, pgMonthlyRent: 150000, tenants: 11 })!;
    expect(rankTips([r, null, o]).map((t) => t.id)).toEqual([o.id, r.id]);
  });
  it("drops a tip that is not sure enough", () => {
    const r = repairTip({ item: "FAN", room: null, repairs: 3, spent: 1500, price: 2800, pct: 54, recent: 3, level: "watch", people: 1, sharedBy: false });
    expect(rankTips([{ ...r, sure: { n: 1, note: { key: "x" } } }])).toEqual([]);
  });
});

describe("repairsAhead", () => {
  it("says how many more repairs it takes to reach half a new one", () => {
    // 3 repairs, 11,500 spent: about 3,833 each; half of 38,000 is 19,000; 7,500 more is 2 repairs
    expect(repairsAhead(11500, 3, 38000)).toEqual({ key: "tpRepairAheadHalfN", vars: { n: 2 } });
    expect(repairsAhead(17000, 3, 38000)?.key).toBe("tpRepairAheadHalf1");
  });
  it("then counts towards the whole price, and says nothing once it has been passed", () => {
    expect(repairsAhead(20000, 4, 38000)).toEqual({ key: "tpRepairAheadFullN", vars: { n: 4 } });
    expect(repairsAhead(38000, 4, 38000)).toBeUndefined();
    expect(repairsAhead(0, 0, 38000)).toBeUndefined();
  });
});
