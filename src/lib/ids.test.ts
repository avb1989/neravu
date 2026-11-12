import { describe, expect, it } from "vitest";
import { chargeRef, parseChargeRef, tenantCodeText, composeTenantCode, ownerCode, parseCode, paymentRef, propertyCode } from "./ids";

describe("owner, property, tenant and payment numbers", () => {
  it("writes them the same way everywhere", () => {
    expect(ownerCode(12)).toBe("N12");
    expect(propertyCode(34)).toBe("P34");
    expect(composeTenantCode(12, 34, 123)).toBe("N12-P34-T123");
    expect(paymentRef(123)).toBe("NVP-123");
    expect(composeTenantCode(123456, 7, 1234567)).toBe("N123456-P7-T1234567");
  });
  it("a tenant's full ID is read back however it was typed", () => {
    expect(parseCode("o12-p34-t123")).toEqual({ kind: "tenant", code: "N12-P34-T123", n: 123 });
    expect(parseCode(" N12P34T123 ")).toEqual({ kind: "tenant", code: "N12-P34-T123", n: 123 });
    expect(parseCode(" O0012P0034T000123 ")).toEqual({ kind: "tenant", code: "N12-P34-T123", n: 123 }); // old printed form
  });
  it("still reads the first form of the tenant number, and payment references", () => {
    expect(parseCode("nvt-000123")).toEqual({ kind: "tenant", n: 123 });
    expect(parseCode(" NVP000045 ")).toEqual({ kind: "payment", n: 45 });
  });
  it("shows any stored tenant ID in the short form", () => {
    expect(tenantCodeText("O0001-P0001-T000021")).toBe("N1-P1-T21");
    expect(tenantCodeText("N43-P40-T302")).toBe("N43-P40-T302");
    expect(tenantCodeText("something else")).toBe("something else");
  });
  it("leaves ordinary searches alone", () => {
    expect(parseCode("Ravi")).toBeNull();
    expect(parseCode("9876500002")).toBeNull();
    expect(parseCode("NVT-0")).toBeNull();
    expect(parseCode("O12-P34")).toBeNull();
  });
  it("gives every charge its own reference by kind", () => {
    expect(chargeRef("RENT", 540)).toBe("R-540");
    expect(chargeRef("DEPOSIT", 541)).toBe("D-541");
    expect(chargeRef("ELECTRICITY", 542)).toBe("E-542");
    expect(chargeRef("MAINTENANCE", 543)).toBe("M-543");
    expect(chargeRef("OTHER", 544)).toBe("C-544");
  });
  it("reads a typed charge reference", () => {
    expect(parseChargeRef("r-540")).toBe(540);
    expect(parseChargeRef("paid for D 541 thanks")).toBe(541);
    expect(parseChargeRef("R0012")).toBe(12);
    expect(parseChargeRef("N43-P40-T302")).toBeNull();
    expect(parseChargeRef("hello")).toBeNull();
  });
});
