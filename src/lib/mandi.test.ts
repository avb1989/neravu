import { describe, expect, it } from "vitest";
import { matchVeg, paidPerKg, parseMandi, shopPriceRange, wholesalePerKg } from "./mandi";

// Records copied from real answers of the daily price data (25 Nov 2026), including two onion rows with wrong units.
const onion = {
  records: [
    { state: "Haryana", district: "Sirsa", market: "Rania(Jiwan nagar) APMC", commodity: "Onion", variety: "Other", grade: "Non-FAQ", arrival_date: "25/11/2026", min_price: 110, max_price: 145, modal_price: 125 },
    { state: "Haryana", district: "Sirsa", market: "Rania APMC", commodity: "Onion", variety: "Other", grade: "Non-FAQ", arrival_date: "25/11/2026", min_price: 0.11, max_price: 0.14000000000000001, modal_price: 0.12 },
    { state: "Punjab", district: "Ropar (Rupnagar)", market: "Chamkaur Sahib APMC", commodity: "Onion", variety: "Onion", grade: "Medium", arrival_date: "25/11/2026", min_price: 5000, max_price: 5000, modal_price: 5000 },
    { state: "Punjab", district: "Sangrur", market: "Malerkotla APMC", commodity: "Onion", variety: "Other", grade: "Local", arrival_date: "25/11/2026", min_price: 3000, max_price: 3800, modal_price: 3600 },
    { state: "Tamil Nadu", district: "Dharmapuri", market: "Dharmapuri(Uzhavar Sandhai )", commodity: "Onion", variety: "Bellary", grade: "Local", arrival_date: "25/11/2026", min_price: 6000, max_price: 6400, modal_price: 6200 },
  ],
};

describe("parseMandi", () => {
  it("reads rows and turns the date into year-month-day", () => {
    const rows = parseMandi(onion);
    expect(rows).toHaveLength(5);
    expect(rows[2]).toMatchObject({ state: "Punjab", commodity: "Onion", date: "2026-11-25", modalQ: 5000 });
  });
  it("drops rows with no usable price or date, and copes with a broken answer", () => {
    expect(parseMandi({ records: [{ commodity: "Onion", arrival_date: "bad", modal_price: 5000 }, { commodity: "Onion", arrival_date: "25/11/2026", modal_price: "x" }] })).toEqual([]);
    expect(parseMandi(null)).toEqual([]);
    expect(parseMandi({ status: "error" })).toEqual([]);
  });
});

describe("wholesalePerKg", () => {
  it("converts quintal prices to kilos and ignores prices that cannot be real", () => {
    const w = wholesalePerKg(parseMandi(onion), "ONION")!;
    // 125 and 0.12 a quintal are wrong units; 5000, 3600 and 6200 a quintal are 50, 36 and 62 a kg
    expect(w.markets).toBe(3);
    expect(w.perKg).toBe(50);
    expect(w.date).toBe("2026-11-25");
  });
  it("gives no number when too few markets agree", () => {
    expect(wholesalePerKg(parseMandi(onion).slice(0, 4), "ONION")).toBeNull();
    expect(wholesalePerKg(parseMandi(onion), "TOMATO")).toBeNull();
  });
  it("throws away a price far from the rest", () => {
    const rows = parseMandi({ records: [3000, 3200, 3100, 9000].map((p, i) => ({ state: "X", market: `m${i}`, commodity: "Onion", arrival_date: "25/11/2026", modal_price: p })) });
    expect(wholesalePerKg(rows, "ONION")?.perKg).toBe(31);
  });
});

describe("shopPriceRange", () => {
  it("adds transport, the shop's margin and the spoilt share, and more for a vegetable that spoils faster", () => {
    // 43 a kg wholesale onion: 43 x 1.08 x 1.12 / 0.95 = 54.7 and x 1.25 / 0.95 = 61.1
    expect(shopPriceRange("ONION", 43)).toEqual({ low: 55, high: 61 });
    const t = shopPriceRange("TOMATO", 43);
    expect(t.high).toBeGreaterThan(shopPriceRange("POTATO", 43).high);
  });
});

describe("matchVeg and paidPerKg", () => {
  it("finds the vegetable on a bill in English and in the local scripts", () => {
    expect(matchVeg("Onion - big")).toBe("ONION");
    expect(matchVeg("ಈರುಳ್ಳಿ 5kg")).toBe("ONION");
    expect(matchVeg("टमाटर")).toBe("TOMATO");
    expect(matchVeg("Aloo")).toBe("POTATO");
    expect(matchVeg("Onionring masala")).toBeNull();
    expect(matchVeg("Rice")).toBeNull();
  });
  it("works out the price per kg over several bills, and needs a fair amount bought", () => {
    const lines = [{ name: "Onion", quantity: 10, amount: 520 }, { name: "Onions big", quantity: 20, amount: 1040 }, { name: "Rice", quantity: 25, amount: 1500 }];
    expect(paidPerKg(lines, "ONION")).toEqual({ perKg: 52, kg: 30, buys: 2 });
    expect(paidPerKg([{ name: "Onion", quantity: 2, amount: 100 }], "ONION")).toBeNull();
  });
});
