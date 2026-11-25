import { describe, expect, it } from "vitest";
import { paymentSearchWhere, wordMatches } from "./payment-search";

const text = (w: string) => JSON.stringify(wordMatches(w));
const where = (q: string) => JSON.stringify(paymentSearchWhere(q));

describe("payment search", () => {
  it("does nothing for an empty box", () => {
    expect(paymentSearchWhere("")).toBeNull();
    expect(paymentSearchWhere("   ")).toBeNull();
  });
  it("finds a payment by its number, however it is typed", () => {
    for (const q of ["NVP-236", "nvp 236", "NVP236", "236"]) expect(where(q), q).toContain('"id":236');
  });
  it("finds a tenant by any form of the ID", () => {
    for (const q of ["N1-P14-T66", "O0001-P0014-T000066", "NVT-66", "T66"]) expect(where(q), q).toContain('"tenantNo":66');
    expect(where("P14")).toContain('"propertyNo":14');
  });
  it("finds a charge by its reference", () => {
    for (const q of ["R-317", "r 317", "R317"]) expect(where(q), q).toContain('"chargeNo":317');
  });
  it("reads amounts with commas, rupee signs and paise", () => {
    expect(where("₹15,000")).toContain('"amount":15000');
    expect(text("7998.52")).toContain('"amount":8000,"roundingPaise":-148');
    expect(text("7998.52")).toContain('"bankAmountPaise":799852');
  });
  it("never sends a number the database cannot hold (a phone number must not cause an error)", () => {
    const s = text("9822011130");
    expect(s).not.toContain('"amount":9822011130');
    expect(s).not.toContain('"id":9822011130');
    expect(s).toContain('"phone":{"contains":"9822011130"');
  });
  it("matches a UTR, or any part of it, in the payment and in the screenshot", () => {
    const s = text("UPI300482");
    expect(s).toContain('"reference":{"contains":"UPI300482"');
    expect(s).toContain('"utr":{"contains":"UPI300482"');
  });
  it("understands words: kind of charge, way of paying, month, date", () => {
    expect(text("rent")).toContain('"type":"RENT"');
    expect(text("cash")).toContain('"method":"CASH"');
    expect(text("november")).toContain('"endsWith":"-11"');
    expect(text("2026-11")).toContain('"period":"2026-11"');
    expect(text("19/11/2026")).toContain('"paidOn"');
    expect(text("refund")).toContain('"amount":{"lt":0}');
  });
  it("needs every word to match something, and ignores a typed +91", () => {
    expect(JSON.parse(where("priya upi")).AND).toHaveLength(2);
    expect(JSON.parse(where("+91 9822011130")).AND).toHaveLength(1);
  });
});
