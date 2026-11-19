import { describe, expect, it } from "vitest";
import { estimateCost, ratesFromEnv } from "./wa-cost";

describe("WhatsApp cost estimate", () => {
  it("reads the rates from settings and guesses nothing", () => {
    expect(ratesFromEnv({})).toEqual({ template: null, service: null, freeService: 0 });
    expect(ratesFromEnv({ WA_RATE_TEMPLATE: "0.5", WA_RATE_SERVICE: "0.2", WA_FREE_SERVICE: "1000" })).toEqual({ template: 0.5, service: 0.2, freeService: 1000 });
    expect(ratesFromEnv({ WA_RATE_TEMPLATE: "abc", WA_RATE_SERVICE: "-1" })).toEqual({ template: null, service: null, freeService: 0 });
  });
  it("charges template messages, and normal messages after the free ones", () => {
    const e = estimateCost({ template: 200, service: 1500 }, { template: 0.5, service: 0.2, freeService: 1000 });
    expect(e.template).toBe(100);
    expect(e.service).toBeCloseTo(100);
    expect(e.total).toBeCloseTo(200);
  });
  it("has no total while a rate is missing", () => {
    expect(estimateCost({ template: 10, service: 10 }, { template: 1, service: null, freeService: 0 })).toEqual({ template: 10, service: null, total: null });
  });
  it("normal messages inside the free allowance cost nothing", () => {
    expect(estimateCost({ template: 0, service: 500 }, { template: 1, service: 1, freeService: 1000 }).service).toBe(0);
  });
});
