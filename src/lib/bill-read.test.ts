import { describe, expect, it } from "vitest";
import { cleanDate, firstDue, matchBill, nearestEvery, parseBillRead, periodMonths, pickAmount } from "./bill-read";

const asOf = new Date(Date.UTC(2026, 10, 29));
const raw = (o: Record<string, unknown> = {}) => ({ is_bill: true, kind: "subscription_plan", biller: "Airtel Xstream", title: "Airtel broadband", category: "Internet & TV", amount_payable: 6000, due_date: "2026-12-30", period_start: "2027-01-01", period_end: "2027-06-30", ...o });

describe("reading a bill", () => {
  it("reads a six month internet plan: amount, due date, period, and how often", () => {
    const r = parseBillRead(raw(), asOf);
    expect(r).toMatchObject({ isBill: true, title: "Airtel broadband", category: "Internet & TV", amount: 6000, dueDate: "2026-12-30", periodStart: "2027-01-01", periodEnd: "2027-06-30", every: 6, check: [] });
  });
  it("says nothing is a bill when the picture is not one", () => {
    expect(parseBillRead({ is_bill: false }, asOf).isBill).toBe(false);
    expect(parseBillRead(null, asOf).isBill).toBe(false);
    expect(parseBillRead("hello", asOf).isBill).toBe(false);
  });
  it("never lets a made-up value through: bad amounts, impossible or far dates", () => {
    const r = parseBillRead(raw({ amount_payable: -5, due_date: "2026-02-31", period_start: "1999-01-01", period_end: "2099-01-01" }), asOf);
    expect(r.amount).toBeNull();
    expect(r.dueDate).toBeNull();
    expect(r.periodStart).toBeNull();
    expect(r.check).toEqual(expect.arrayContaining(["amount", "due"]));
    expect(parseBillRead(raw({ amount_payable: 99_999_999 }), asOf).amount).toBeNull();
  });
  it("accepts an amount written with commas or a rupee sign", () => {
    expect(parseBillRead(raw({ amount_payable: "₹ 12,500" }), asOf).amount).toBe(12500);
  });
  it("asks the person to check when the lines do not add up to the amount", () => {
    const r = parseBillRead(raw({ amount_payable: 1000, charges: [{ name: "a", amount: 400 }, { name: "b", amount: 400 }] }), asOf);
    expect(r.check).toContain("amount");
    expect(r.notes.join(" ")).toMatch(/add up to ₹800/);
    expect(parseBillRead(raw({ amount_payable: 1000, charges: [{ name: "a", amount: 600 }, { name: "b", amount: 400 }] }), asOf).check).not.toContain("amount");
  });
  it("works out how often from the period when the bill does not say", () => {
    expect(parseBillRead(raw({ period_start: "2027-01-01", period_end: "2027-03-31" }), asOf).every).toBe(3);
    expect(parseBillRead(raw({ period_start: "2027-04-01", period_end: "2028-03-31" }), asOf).every).toBe(12);
    expect(parseBillRead(raw({ period_start: null, period_end: null }), asOf).check).toContain("every");
  });
  it("treats a one time bill as one time, and maps odd gaps to the nearest choice", () => {
    expect(parseBillRead(raw({ one_time: true }), asOf).every).toBe(0);
    expect(parseBillRead(raw({ recurrence_months: 2 }), asOf).every).toBe(1);
    expect(parseBillRead(raw({ recurrence_months: 24 }), asOf).every).toBe(12);
    expect(nearestEvery(5)).toBe(6);
    expect(nearestEvery(4)).toBe(3);
  });
  it("knows when a document says it is already paid", () => {
    const r = parseBillRead(raw({ kind: "paid_receipt", already_paid: true, paid_on: "2026-11-20", due_date: null }), asOf);
    expect(r.paid).toBe(true);
    expect(r.paidOn).toBe("2026-11-20");
    expect(r.check).not.toContain("due");
  });
  it("falls back to Other for a category that is not ours", () => {
    expect(parseBillRead(raw({ category: "Space travel" }), asOf).category).toBe("Other");
  });
});

describe("dates and periods", () => {
  it("accepts real dates near today and nothing else", () => {
    expect(cleanDate("2026-12-01", asOf)).toBe("2026-12-01");
    expect(cleanDate("2026-12-1", asOf)).toBeNull();
    expect(cleanDate("2026-13-01", asOf)).toBeNull();
    expect(cleanDate(20261201, asOf)).toBeNull();
  });
  it("counts the months in a period", () => {
    expect(periodMonths("2027-01-01", "2027-06-30")).toBe(6);
    expect(periodMonths("2027-06-30", "2027-01-01")).toBeNull();
  });
  it("picks the first due date: stated, else the start of a period still ahead, else a fortnight after the bill date", () => {
    const base = parseBillRead(raw({ due_date: null, bill_date: "2026-11-10" }), asOf);
    expect(firstDue({ ...base, dueDate: "2026-12-05" }, asOf)).toEqual({ date: "2026-12-05", guessed: false });
    expect(firstDue({ ...base, periodStart: "2027-01-01" }, asOf)).toEqual({ date: "2027-01-01", guessed: true });
    expect(firstDue({ ...base, periodStart: null }, asOf)).toEqual({ date: "2026-11-25", guessed: true });
  });
});

describe("matching a bill already on the list", () => {
  const bills = [{ id: "1", name: "Airtel broadband", category: "Internet & TV", everyMonths: 6 }, { id: "2", name: "BESCOM electricity", category: "Electricity", everyMonths: 1 }];
  it("finds the same biller", () => {
    expect(matchBill(parseBillRead(raw(), asOf), bills)?.id).toBe("1");
  });
  it("finds nothing when no name is alike, and is not fooled by a short name", () => {
    expect(matchBill(parseBillRead(raw({ biller: "Jio Fiber", title: "Jio Fiber" }), asOf), bills)).toBeNull();
    expect(matchBill(parseBillRead(raw({ biller: "AB", title: "AB" }), asOf), [{ id: "3", name: "AB", category: "Other", everyMonths: 1 }])).toBeNull();
  });
});

describe("the amount when the reader did not name it", () => {
  const seen = [{ label: "GST 18%", amount: 190 }, { label: "Total", amount: 1250 }, { label: "Net payable", amount: 1240 }, { label: "Previous balance", amount: 500 }];
  it("picks the payable figure first, then a total, and never a tax or an old balance", () => {
    expect(pickAmount(seen)).toEqual({ amount: 1240, label: "Net payable" });
    expect(pickAmount(seen.filter((x) => x.label !== "Net payable"))).toEqual({ amount: 1250, label: "Total" });
    expect(pickAmount([{ label: "GST 18%", amount: 190 }, { label: "Previous balance", amount: 500 }])).toBeNull();
    expect(pickAmount("x")).toBeNull();
  });
  it("fills the amount from the figures seen, and asks the person to check", () => {
    const r = parseBillRead(raw({ amount_payable: null, amounts_seen: seen }), asOf);
    expect(r.amount).toBe(1240);
    expect(r.check).toContain("amount");
    expect(r.notes.join(" ")).toMatch(/Net payable/);
  });
  it("keeps the amount the reader named", () => {
    expect(parseBillRead(raw({ amount_payable: 999, amounts_seen: seen }), asOf).amount).toBe(999);
  });
});

describe("a bill that ends in credit (Karnataka electricity, net payable -498)", () => {
  const bescom = raw({
    kind: "utility_bill", biller: "BESCOM", title: "BESCOM electricity", category: "Electricity",
    amount_payable: -498, current_charges: 21.15, amounts_seen: [{ label: "Cur.Demand Payable", amount: 21.15 }, { label: "Arrears", amount: -519 }, { label: "Net Payable", amount: -498 }],
    due_date: "2025-05-15", bill_date: "2025-05-01", period_start: "2025-04-01", period_end: "2025-05-01", recurrence_months: 1,
  });
  it("reads this period's charges as the amount and says nothing is due", () => {
    const r = parseBillRead(bescom, asOf);
    expect(r.amount).toBe(21);
    expect(r.credit).toBe(498);
    expect(r.every).toBe(1);
    expect(r.check).toContain("amount");
    expect(r.notes.join(" ")).toMatch(/credit of ₹498/);
  });
  it("says when the bill is old", () => {
    expect(parseBillRead(bescom, asOf).notes.join(" ")).toMatch(/fell due \d+ days ago/);
  });
  it("keeps the amount empty (and asks) when a credit comes with no current charges", () => {
    const r = parseBillRead({ ...bescom, current_charges: null, amounts_seen: [] }, asOf);
    expect(r.amount).toBeNull();
    expect(r.credit).toBe(498);
  });
  it("treats a zero payable with current charges as nothing due", () => {
    const r = parseBillRead(raw({ amount_payable: 0, current_charges: 300 }), asOf);
    expect(r.amount).toBe(300);
    expect(r.credit).toBeNull();
  });
});
