import { describe, expect, it } from "vitest";
import { afterPayment, BILL_TEMPLATES, billStage, coverMonths, coversMonth, dueState, isBillEvery, monthlyEquivalent, shareOf, monthShares, shareAt } from "./bills";
import { EXPENSE_CATEGORIES } from "./format";

const d = (s: string) => new Date(s + "T00:00:00Z");

describe("bills", () => {
  it("says where a due date stands", () => {
    expect(dueState(d("2027-03-01"), d("2027-03-05"))).toEqual({ days: -4, state: "OVERDUE" });
    expect(dueState(d("2027-03-05"), d("2027-03-05")).state).toBe("TODAY");
    expect(dueState(d("2027-03-20"), d("2027-03-05")).state).toBe("SOON");
    expect(dueState(d("2027-04-04"), d("2027-03-05")).state).toBe("SOON"); // 30 days
    expect(dueState(d("2027-04-05"), d("2027-03-05")).state).toBe("LATER");
  });
  it("spreads a bill over the months it covers", () => {
    expect(monthlyEquivalent(12000, 12)).toBe(1000);
    expect(monthlyEquivalent(1500, 3)).toBe(500);
    expect(monthlyEquivalent(2000, 1)).toBe(2000);
    expect(monthlyEquivalent(5000, 0)).toBe(0);
  });
  it("paying a yearly bill covers 12 months and moves the due date on a year", () => {
    const r = afterPayment(d("2027-04-01"), 12);
    expect([r.coverFrom, r.coverTo, r.next].map((x) => x?.toISOString().slice(0, 10))).toEqual(["2027-04-01", "2028-04-01", "2028-04-01"]);
  });
  it("a monthly bill on the 31st stays at the end of the shorter month", () => {
    expect(afterPayment(d("2027-01-31"), 1).next?.toISOString().slice(0, 10)).toBe("2027-02-28");
  });
  it("a one-time bill has no next date", () => {
    expect(afterPayment(d("2027-04-01"), 0).next).toBeNull();
  });
  it("only accepts the how-often values", () => {
    expect([0, 1, 3, 6, 12].every(isBillEvery)).toBe(true);
    expect([2, 4, 24, -1].some(isBillEvery)).toBe(false);
  });
  it("every template is booked under a real expense cost", () => {
    for (const t of BILL_TEMPLATES) expect((EXPENSE_CATEGORIES as readonly string[]).includes(t.category), t.id).toBe(true);
    expect(new Set(BILL_TEMPLATES.map((t) => t.id)).size).toBe(BILL_TEMPLATES.length);
  });
});

describe("spreading a paid bill over its months", () => {
  it("counts the months a payment covers", () => {
    expect(coverMonths(d("2026-12-07"), d("2027-12-07"))).toBe(12);
    expect(coverMonths(d("2027-01-31"), d("2027-04-30"))).toBe(3);
  });
  it("a yearly payment counts in exactly twelve months, never a thirteenth", () => {
    const from = d("2026-12-07");
    const counted = Array.from({ length: 16 }, (_, i) => new Date(Date.UTC(2026, 10 + i, 1))).filter((m) => coversMonth(from, 12, m));
    expect(counted.length).toBe(12);
    expect(counted[0].toISOString().slice(0, 7)).toBe("2026-12");
    expect(counted[11].toISOString().slice(0, 7)).toBe("2027-11");
  });
  it("a month before the payment starts does not count", () => {
    expect(coversMonth(d("2026-12-07"), 12, d("2026-11-01"))).toBe(false);
    expect(coversMonth(d("2026-12-07"), 0, d("2026-12-01"))).toBe(false);
  });
  it("the shares add back to the amount, within a rupee a month", () => {
    const share = shareOf(12500, 12);
    expect(share).toBe(1042);
    expect(Math.abs(share * 12 - 12500)).toBeLessThan(12);
    expect(shareOf(900, 1)).toBe(900);
  });
});

describe("bill reminder steps", () => {
  it("is quiet until the bill is within the reminder days", () => {
    expect(billStage(8, 7)).toBeNull();
    expect(billStage(7, 7)).toBe("SOON");
    expect(billStage(3, 7)).toBe("SOON");
  });
  it("tells you the day before and on the day", () => {
    expect(billStage(1, 7)).toBe("T1");
    expect(billStage(0, 7)).toBe("T0");
  });
  it("keeps telling you, less and less often, once it is late", () => {
    expect([-1, -2, -3, -6, -7, -13, -14, -29, -30, -90].map((d) => billStage(d, 7))).toEqual(["L1", "L1", "L3", "L3", "L7", "L7", "L14", "L14", "L30", "L30"]);
  });
  it("a bill with no reminder days is only mentioned on the day and after", () => {
    expect(billStage(2, 0)).toBeNull();
    expect(billStage(1, 0)).toBeNull();
    expect(billStage(0, 0)).toBe("T0");
    expect(billStage(-1, 0)).toBe("L1");
  });
});


describe("spreading a payment over the months it covers", () => {
  it("the monthly shares always add up to the payment, to the rupee", () => {
    for (const [amount, months] of [[12000, 12], [10000, 3], [10001, 3], [10000, 12], [999, 6], [1, 12], [100, 1]] as const) {
      const sum = Array.from({ length: months }, (_, k) => shareAt(amount, months, k)).reduce((a, b) => a + b, 0);
      expect(sum, `${amount} over ${months}`).toBe(amount);
    }
  });
  it("hands the leftover rupees to the first months", () => {
    expect([0, 1, 2].map((k) => shareAt(10000, 3, k))).toEqual([3334, 3333, 3333]);
    expect([0, 1, 2].map((k) => shareAt(10001, 3, k))).toEqual([3334, 3334, 3333]);
    expect(shareAt(10000, 3, 3)).toBe(0);
    expect(shareAt(500, 1, 0)).toBe(500);
  });
  it("a payment with no cover counts in full in the month it was paid", () => {
    expect(monthShares({ amount: 700, spentOn: new Date("2026-11-20T00:00:00Z"), coverFrom: null, coverTo: null })).toEqual([{ month: new Date("2026-11-01T00:00:00Z"), share: 700 }]);
  });
  it("a yearly bill counts a twelfth in each of the 12 months from the month its cover starts, however late it was paid", () => {
    // Insurance due 7 Dec 2026, paid on 20 Jan 2027: covers December 2026 to November 2027.
    const s = monthShares({ amount: 12000, spentOn: new Date("2027-01-20T00:00:00Z"), coverFrom: new Date("2026-12-07T00:00:00Z"), coverTo: new Date("2027-12-07T00:00:00Z") });
    expect(s).toHaveLength(12);
    expect(s[0].month).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(s[11].month).toEqual(new Date("2027-11-01T00:00:00Z"));
    expect(s.every((x) => x.share === 1000)).toBe(true);
  });
  it("a cover of one month, or of none, still counts the whole payment once", () => {
    expect(monthShares({ amount: 500, spentOn: new Date("2026-11-20T00:00:00Z"), coverFrom: new Date("2026-11-05T00:00:00Z"), coverTo: new Date("2026-12-05T00:00:00Z") })).toEqual([{ month: new Date("2026-11-01T00:00:00Z"), share: 500 }]);
    expect(monthShares({ amount: 500, spentOn: new Date("2026-11-20T00:00:00Z"), coverFrom: new Date("2026-11-05T00:00:00Z"), coverTo: new Date("2026-11-05T00:00:00Z") })).toEqual([{ month: new Date("2026-11-01T00:00:00Z"), share: 500 }]);
  });
});

import { daySplit as _daySplit, invoiceShares as _invoiceShares } from "./bills";
describe("a bill counts in the months it is for, day by day", () => {
  const dd = (s: string) => new Date(`${s}T00:00:00Z`);
  const iso = (x: Date) => x.toISOString().slice(0, 7);
  it("splits 5 April to 5 May (31 days) into 26 days in April and 5 in May", () => {
    const r = _invoiceShares(3100, dd("2025-04-05"), dd("2025-05-05"));
    expect(r.map((x) => [iso(x.month), x.share])).toEqual([["2025-04", 2600], ["2025-05", 500]]);
  });
  it("counts both the first and the last day", () => {
    expect(_daySplit(3100, dd("2025-04-05"), dd("2025-05-06")).map((x) => x.days)).toEqual([26, 5]);
  });
  it("always adds up to the amount, to the rupee", () => {
    for (const amt of [1, 7, 21, 100, 3333, 12_345]) {
      expect(_invoiceShares(amt, dd("2025-04-05"), dd("2025-05-05")).reduce((s, x) => s + x.share, 0)).toBe(amt);
    }
    expect(_invoiceShares(21, dd("2025-04-01"), dd("2025-05-01")).reduce((s, x) => s + x.share, 0)).toBe(21);
  });
  it("splits a six month plan from the 5th over seven months by days", () => {
    const r = _invoiceShares(6000, dd("2027-01-05"), dd("2027-07-04"));
    expect(r.map((x) => iso(x.month))).toEqual(["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06", "2027-07"]);
    expect(r.reduce((s, x) => s + x.share, 0)).toBe(6000);
  });
  it("puts a whole calendar month in that month", () => {
    expect(_invoiceShares(900, dd("2025-04-01"), dd("2025-04-30")).map((x) => [iso(x.month), x.share])).toEqual([["2025-04", 900]]);
  });
  it("a one day period is that day", () => {
    expect(_invoiceShares(50, dd("2025-04-10"), dd("2025-04-10")).map((x) => [iso(x.month), x.share])).toEqual([["2025-04", 50]]);
  });
});
