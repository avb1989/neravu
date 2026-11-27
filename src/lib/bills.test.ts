import { describe, expect, it } from "vitest";
import { afterPayment, BILL_TEMPLATES, dueState, isBillEvery, monthlyEquivalent } from "./bills";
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
