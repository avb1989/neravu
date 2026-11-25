import { describe, expect, it } from "vitest";
import { EXPENSE_CATEGORIES } from "./format";
import { categoryChoices, chooseCategory, classifyExpense, distance, stem } from "./expense-category";

const cat = (q: string) => classifyExpense(q)?.category ?? null;

describe("expense category from typed words", () => {
  it("understands the plain words, with an amount around them", () => {
    expect(cat("groceries 1500")).toBe("Groceries");
    expect(cat("1200 for kirana saman")).toBe("Groceries");
    expect(cat("veg 450")).toBe("Daily fresh");
    expect(cat("milk ₹300")).toBe("Daily fresh");
    expect(cat("diesel for dg 4000")).toBe("Diesel (generator)");
    expect(cat("gas cylinder 1800")).toBe("Cooking gas");
    expect(cat("water tanker 600")).toBe("Water");
    expect(cat("wifi 999")).toBe("Internet & TV");
    expect(cat("cook salary 9000")).toBe("Staff salary");
    expect(cat("building rent 50000")).toBe("Rent / lease");
    expect(cat("tank cleaning 1500")).toBe("Cleaning & housekeeping");
    expect(cat("bedsheets 3000")).toBe("Furniture & bedding");
    expect(cat("swiggy 450")).toBe("Food from outside");
    expect(cat("current bill 3000")).toBe("Electricity");
    expect(cat("eb bill")).toBe("Electricity");
  });
  it("copes with plurals and -ing", () => {
    expect(cat("vegetables 500")).toBe("Daily fresh");
    expect(cat("tomatoes 200")).toBe("Daily fresh");
    expect(cat("repairing 900")).toBe("Repairs & maintenance");
    expect(cat("plumbers 900")).toBe("Repairs & maintenance");
    expect(cat("mattresses 9000")).toBe("Furniture & bedding");
    expect(stem("groceries")).toBe("grocery");
    expect(stem("cleaning")).toBe("clean");
  });
  it("copes with spelling mistakes", () => {
    expect(cat("grocries 1500")).toBe("Groceries");
    expect(cat("grocry 1500")).toBe("Groceries");
    expect(cat("groceris 1500")).toBe("Groceries");
    expect(cat("vegitables 600")).toBe("Daily fresh");
    expect(cat("plumer 500")).toBe("Repairs & maintenance");
    expect(cat("diesal 3000")).toBe("Diesel (generator)");
    expect(cat("cylindr 1900")).toBe("Cooking gas");
    expect(cat("electrcity 5000")).toBe("Electricity");
    expect(cat("internt 900")).toBe("Internet & TV");
    expect(cat("salery 8000")).toBe("Staff salary");
    expect(cat("matress 7000")).toBe("Furniture & bedding");
  });
  it("does not mistake short words for others", () => {
    expect(cat("tab 500")).toBeNull();
    expect(cat("map 500")).toBeNull();
    expect(distance("tap", "tab")).toBe(1);
  });
  it("understands Kannada, Telugu and Hindi, in their own script and in English letters", () => {
    expect(cat("ಕಿರಾಣಿ 1500")).toBe("Groceries");
    expect(cat("ಹಾಲು 300")).toBe("Daily fresh");
    expect(cat("किराना 2000")).toBe("Groceries");
    expect(cat("दूध 300")).toBe("Daily fresh");
    expect(cat("కూరగాయలు 500")).toBe("Daily fresh");
    expect(cat("sambala 8000")).toBe("Staff salary");
    expect(cat("tarakari 600")).toBe("Daily fresh");
    expect(cat("paal 400")).toBe("Daily fresh");
  });
  it("prefers the longer phrase: AC gas is a repair, not cooking gas", () => {
    expect(cat("ac gas filling 2500")).toBe("Repairs & maintenance");
    expect(cat("tea powder 300")).toBe("Groceries");
    expect(cat("tea 40")).toBe("Food from outside");
  });
  it("says nothing when nothing fits or two categories tie", () => {
    expect(cat("something random 500")).toBeNull();
    expect(cat("")).toBeNull();
    expect(cat("1500")).toBeNull();
  });
  it("chooses between the typed words and what the AI read", () => {
    expect(chooseCategory("Other", "groceries 1500")).toEqual({ category: "Groceries", sure: true });
    expect(chooseCategory("Groceries", "groceries 1500").sure).toBe(true);
    expect(chooseCategory("Water", "groceries 1500")).toEqual({ category: "Groceries", sure: false });
    expect(chooseCategory("Cleaning & housekeeping", "xyzzy 500")).toEqual({ category: "Cleaning & housekeeping", sure: true });
    expect(chooseCategory(null, "xyzzy 500")).toEqual({ category: "Other", sure: false });
    expect(chooseCategory("Not a category", "xyzzy 500").category).toBe("Other");
  });
  it("offers a short list to change to, with the likely ones first, never the current one", () => {
    const c = categoryChoices("ac gas filling", "Other");
    expect(c[0]).toBe("Repairs & maintenance");
    expect(c).toContain("Cooking gas");
    expect(c.length).toBeLessThanOrEqual(9);
    expect(categoryChoices("x", "Groceries")).not.toContain("Groceries");
    for (const x of c) expect(EXPENSE_CATEGORIES as readonly string[]).toContain(x);
  });
});

import { parseReceipt } from "./receipt";
describe("a bill read as Other gets its category from the shop and the lines", () => {
  it("uses the words on the bill when the reader gave no category", () => {
    const r = parseReceipt({ is_receipt: true, vendor: "Sri Lakshmi Kirana Stores", category: "Other", items: [{ name: "Toor dal 5kg", amount: 700 }, { name: "Sugar", amount: 90 }], total: 790 });
    expect(r.category).toBe("Groceries");
    expect(parseReceipt({ is_receipt: true, vendor: "Anand Plumbers", items: [{ name: "Tap fitting", amount: 300 }], total: 300 }).category).toBe("Repairs & maintenance");
  });
  it("keeps the reader's category when it gave one", () => {
    expect(parseReceipt({ is_receipt: true, vendor: "Kirana", category: "Water", items: [{ name: "x", amount: 5 }], total: 5 }).category).toBe("Water");
  });
});
