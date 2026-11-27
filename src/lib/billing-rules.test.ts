import { describe, expect, it } from "vitest";
import { addMonths, billingState, coveredUntil, daysLeft, extendedUntil, freeEnd, invoiceAmount } from "./billing-rules";

const d = (s: string) => new Date(s + "T00:00:00Z");
const joined = { createdAt: d("2027-01-31"), freeUntil: null, paidUntil: null };

describe("billing rules", () => {
  it("adds months without spilling into the next month", () => {
    expect(addMonths(d("2027-01-31"), 1).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(addMonths(d("2027-11-15"), 3).toISOString().slice(0, 10)).toBe("2028-02-15");
  });
  it("free for 3 months after joining unless Neravu sets another day", () => {
    expect(freeEnd(joined).toISOString().slice(0, 10)).toBe("2027-04-30");
    expect(freeEnd({ ...joined, freeUntil: d("2028-01-31") }).toISOString().slice(0, 10)).toBe("2028-01-31");
  });
  it("is off while no price is set", () => {
    expect(billingState(joined, d("2030-01-01"), false)).toBe("OFF");
  });
  it("free, then due, then locked after 7 days", () => {
    expect(billingState(joined, d("2027-03-01"), true)).toBe("FREE");
    expect(billingState(joined, d("2027-05-03"), true)).toBe("DUE");
    expect(billingState(joined, d("2027-05-07"), true)).toBe("DUE");
    expect(billingState(joined, d("2027-05-08"), true)).toBe("LOCKED");
  });
  it("paid months start after the free months, so nothing free is lost", () => {
    const until = extendedUntil(joined, 1, d("2027-02-01"));
    expect(until.toISOString().slice(0, 10)).toBe("2027-05-30");
    const o = { ...joined, paidUntil: until };
    expect(billingState(o, d("2027-05-01"), true)).toBe("PAID");
    expect(coveredUntil(o)).toEqual(until);
    expect(daysLeft(o, d("2027-05-20"))).toBe(10);
  });
  it("an owner already late starts from today", () => {
    expect(extendedUntil(joined, 3, d("2027-08-10")).toISOString().slice(0, 10)).toBe("2027-11-10");
  });
  it("amount is PGs x price x months", () => {
    expect(invoiceAmount(2, 499, 3)).toBe(2994);
    expect(invoiceAmount(0, 499, 3)).toBe(0);
  });
});

import { coverFor, receiptRef } from "./billing-rules";
describe("receipts", () => {
  it("numbers read NR-0001", () => {
    expect(receiptRef(1)).toBe("NR-0001");
    expect(receiptRef(12345)).toBe("NR-12345");
  });
  it("a payment covers from where cover ends, or from today if late", () => {
    const c = coverFor(joined, 1, d("2027-02-01"));
    expect([c.from, c.to].map((x) => x.toISOString().slice(0, 10))).toEqual(["2027-04-30", "2027-05-30"]);
    const late = coverFor(joined, 1, d("2027-08-10"));
    expect([late.from, late.to].map((x) => x.toISOString().slice(0, 10))).toEqual(["2027-08-10", "2027-09-10"]);
  });
});

import { cleanReferralCode, newReferralCode, referralDays, samePayer } from "./billing-rules";
describe("referral rules", () => {
  it("up to 30 free days, never more than the friend paid for", () => {
    expect(referralDays({ friendPaid: 499, referrerMonthly: 499, alreadyDays: 0 })).toBe(30);
    expect(referralDays({ friendPaid: 2994, referrerMonthly: 499, alreadyDays: 0 })).toBe(30);
    // a referrer on 5 PGs (2495 a month) brought a friend who paid 499: worth 6 days, not 30
    expect(referralDays({ friendPaid: 499, referrerMonthly: 2495, alreadyDays: 0 })).toBe(6);
    expect(referralDays({ friendPaid: 0, referrerMonthly: 499, alreadyDays: 0 })).toBe(0);
  });
  it("stops at 300 days in all", () => {
    expect(referralDays({ friendPaid: 499, referrerMonthly: 499, alreadyDays: 280 })).toBe(20);
    expect(referralDays({ friendPaid: 499, referrerMonthly: 499, alreadyDays: 300 })).toBe(0);
  });
  it("making a second account and paying for it never earns a profit", () => {
    for (const [pgs, friendPgs, months] of [[5, 1, 1], [10, 1, 3], [3, 3, 1], [1, 2, 12]]) {
      const price = 499;
      const paid = friendPgs * price * months;
      const days = referralDays({ friendPaid: paid, referrerMonthly: pgs * price, alreadyDays: 0 });
      const valueGiven = (days / 30) * pgs * price; // what the referrer saves
      expect(valueGiven).toBeLessThanOrEqual(paid + 1);
    }
  });
  it("matches the same payer by mobile, email or UPI ID", () => {
    expect(samePayer({ contact: "+919876543210" }, { contact: "9876543210" })).toBe(true);
    expect(samePayer({ email: "A@x.com" }, { email: "a@x.com " })).toBe(true);
    expect(samePayer({ vpa: "ravi@upi" }, { vpa: "RAVI@upi" })).toBe(true);
    expect(samePayer({ contact: "9876543210", email: "a@x.com" }, { contact: "9000000000", email: "b@x.com" })).toBe(false);
    expect(samePayer({}, {})).toBe(false);
    expect(samePayer({ contact: "123" }, { contact: "123" })).toBe(false);
  });
  it("codes are 6 characters without look-alikes", () => {
    for (let i = 0; i < 50; i++) expect(newReferralCode()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  });
  it("cleans a code from a link", () => {
    expect(cleanReferralCode(" ab3k9z ")).toBe("AB3K9Z");
    expect(cleanReferralCode("a b")).toBeNull();
    expect(cleanReferralCode("<script>")).toBeNull();
    expect(cleanReferralCode(undefined)).toBeNull();
  });
});

import { reminderStage } from "./billing-rules";
describe("reminder ladder", () => {
  const end = d("2027-05-01");
  const at = (days: number) => new Date(end.getTime() + days * 24 * 3600_000);
  it("is quiet until a week before the end", () => {
    expect(reminderStage(end, at(-8))).toBeNull();
    expect(reminderStage(end, at(-7))).toBe("T-7");
    expect(reminderStage(end, at(-4))).toBe("T-7");
  });
  it("steps through the week before, the day, and the week after", () => {
    expect([-3, -2, -1, -0.5, 0, 1, 2.9, 3, 5, 6, 7].map((n) => reminderStage(end, at(n)))).toEqual(["T-3", "T-3", "T-1", "T-1", "T0", "T0", "T0", "T+3", "T+3", "T+6", "T+6"]);
  });
  it("locks after 7 days, in step with the lock rule", () => {
    expect(reminderStage(end, at(7.01))).toBe("LOCK");
    expect(billingState({ createdAt: d("2027-01-01"), freeUntil: end, paidUntil: null }, at(7), true)).toBe("DUE");
    expect(billingState({ createdAt: d("2027-01-01"), freeUntil: end, paidUntil: null }, at(7.01), true)).toBe("LOCKED");
  });
});
