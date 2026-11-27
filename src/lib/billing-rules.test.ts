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

import { cleanReferralCode, newReferralCode, referralReward } from "./billing-rules";
describe("referral rules", () => {
  it("1 free month per paying friend, never past 9 (3 + 9 = a year)", () => {
    expect(referralReward(0)).toBe(1);
    expect(referralReward(8)).toBe(1);
    expect(referralReward(9)).toBe(0);
    expect(referralReward(12)).toBe(0);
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
