import { describe, expect, it } from "vitest";
import { composeTenantCode, ownerCode, parseCode, paymentRef, propertyCode } from "./ids";

describe("owner, property, tenant and payment numbers", () => {
  it("writes them the same way everywhere", () => {
    expect(ownerCode(12)).toBe("O0012");
    expect(propertyCode(34)).toBe("P0034");
    expect(composeTenantCode(12, 34, 123)).toBe("O0012-P0034-T000123");
    expect(paymentRef(123)).toBe("NVP-000123");
    expect(composeTenantCode(123456, 7, 1234567)).toBe("O123456-P0007-T1234567");
  });
  it("a tenant's full ID is read back however it was typed", () => {
    expect(parseCode("o12-p34-t123")).toEqual({ kind: "tenant", code: "O0012-P0034-T000123" });
    expect(parseCode(" O0012P0034T000123 ")).toEqual({ kind: "tenant", code: "O0012-P0034-T000123" });
  });
  it("still reads the first form of the tenant number, and payment references", () => {
    expect(parseCode("nvt-000123")).toEqual({ kind: "tenant", n: 123 });
    expect(parseCode(" NVP000045 ")).toEqual({ kind: "payment", n: 45 });
  });
  it("leaves ordinary searches alone", () => {
    expect(parseCode("Ravi")).toBeNull();
    expect(parseCode("9876500002")).toBeNull();
    expect(parseCode("NVT-0")).toBeNull();
    expect(parseCode("O12-P34")).toBeNull();
  });
});
