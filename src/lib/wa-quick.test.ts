import { describe, expect, it } from "vitest";
import { isQuickExpense } from "./wa-quick";

const own = ["Clean the water tank", "RO filter service", "Daily housekeeping", "Lobby AC"];

describe("quick expense", () => {
  it("answers at once for an amount and a clear category word", () => {
    for (const t of ["groceries 1500", "grocry 800", "1200 for kirana saman", "veg 410", "plumer 500", "ಕಿರಾಣಿ 1200", "diesal 3000", "wifi 999"]) expect(isQuickExpense(t, own), t).toBe(true);
  });
  it("needs an amount and a category word", () => {
    expect(isQuickExpense("groceries", own)).toBe(false);
    expect(isQuickExpense("1500", own)).toBe(false);
    expect(isQuickExpense("random thing 500", own)).toBe(false);
  });
  it("leaves things about the PG's own services to the reader", () => {
    expect(isQuickExpense("water tank cleaning 1500", own)).toBe(false);
    expect(isQuickExpense("ro filter 900", own)).toBe(false);
  });
  it("leaves broken things to the reader", () => {
    expect(isQuickExpense("geyser not working 1500 plumber", own)).toBe(false);
    expect(isQuickExpense("tap leak plumber 300", own)).toBe(false);
  });
});
