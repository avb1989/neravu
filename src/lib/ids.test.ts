import { describe, expect, it } from "vitest";
import { paymentRef, parseCode, tenantCode } from "./ids";

describe("tenant numbers and payment references", () => {
  it("writes them the same way everywhere", () => {
    expect(tenantCode(7)).toBe("NVT-000007");
    expect(paymentRef(123)).toBe("NVP-000123");
    expect(tenantCode(1234567)).toBe("NVT-1234567");
  });
  it("reads a typed code back, however it was written", () => {
    expect(parseCode("nvt-000123")).toEqual({ kind: "tenant", n: 123 });
    expect(parseCode(" NVP000045 ")).toEqual({ kind: "payment", n: 45 });
    expect(parseCode("NVT 9")).toEqual({ kind: "tenant", n: 9 });
  });
  it("leaves ordinary searches alone", () => {
    expect(parseCode("Ravi")).toBeNull();
    expect(parseCode("9876500002")).toBeNull();
    expect(parseCode("NVT-0")).toBeNull();
    expect(parseCode("NVX-12")).toBeNull();
  });
});
