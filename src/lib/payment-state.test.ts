import { describe, expect, it } from "vitest";
import { paymentState } from "./payment-state";

const at = new Date("2026-11-20");
describe("paymentState", () => {
  it("is confirmed once reconciled", () => {
    expect(paymentState({ amount: 9000, reconciledAt: at, bankStatus: "MATCHED" })).toBe("CONFIRMED");
    expect(paymentState({ amount: 7500, reconciledAt: at, bankStatus: null })).toBe("CONFIRMED");
  });
  it("is waiting when not reconciled and not found missing", () => {
    expect(paymentState({ amount: 9000, reconciledAt: null, bankStatus: null })).toBe("WAITING");
    expect(paymentState({ amount: 9000, reconciledAt: null, bankStatus: "NO_UTR" })).toBe("WAITING");
    expect(paymentState({ amount: 9000, reconciledAt: null, bankStatus: "AMOUNT_UNREAD" })).toBe("WAITING");
  });
  it("is not found when the bank check could not find it or found less", () => {
    expect(paymentState({ amount: 9000, reconciledAt: null, bankStatus: "MISSING" })).toBe("NOT_FOUND");
    expect(paymentState({ amount: 9000, reconciledAt: null, bankStatus: "SHORT" })).toBe("NOT_FOUND");
  });
  it("is a refund when the amount is negative", () => {
    expect(paymentState({ amount: -3000, reconciledAt: at, bankStatus: null })).toBe("REFUND");
  });
});
