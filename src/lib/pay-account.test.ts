import { describe, expect, it } from "vitest";
import { payTo } from "./pay-account";
import { payLinksOn } from "./pay-mode";

const main = { upiId: "main@bank", payQr: "upi://pay?pa=main@bank" };

describe("payTo: where a tenant pays", () => {
  it("uses the owner's main UPI ID and QR when the property has none of its own", () => {
    expect(payTo(main, { upiId: null, payQr: null })).toEqual({ upiId: "main@bank", payQr: "upi://pay?pa=main@bank" });
    expect(payTo(main, null)).toEqual({ upiId: "main@bank", payQr: "upi://pay?pa=main@bank" });
  });
  it("uses the property's own UPI ID, and never the owner's QR with it", () => {
    expect(payTo(main, { upiId: "ravi@bank", payQr: null })).toEqual({ upiId: "ravi@bank", payQr: null });
    expect(payTo(main, { upiId: "ravi@bank", payQr: "upi://pay?pa=ravi@bank" })).toEqual({ upiId: "ravi@bank", payQr: "upi://pay?pa=ravi@bank" });
  });
});

describe("payLinksOn with a property's own UPI ID", () => {
  const owner = { paymentMode: "UPI", upiId: null, razorpayEnabled: false };
  it("is on for the tenants of a property that has its own UPI ID, even when the owner has no main one", () => {
    expect(payLinksOn(owner, { upiId: "ravi@bank" })).toBe(true);
    expect(payLinksOn(owner, { upiId: null })).toBe(false);
    expect(payLinksOn(owner)).toBe(false);
  });
  it("stays on for a property with none of its own when the owner has a main one", () => {
    expect(payLinksOn({ ...owner, upiId: "main@bank" }, { upiId: null })).toBe(true);
  });
  it("is off whatever the property has when the owner collects payments themselves", () => {
    expect(payLinksOn({ ...owner, paymentMode: "NONE" }, { upiId: "ravi@bank" })).toBe(false);
  });
});
