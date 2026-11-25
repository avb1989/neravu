import { describe, expect, it } from "vitest";
import { forecastSignals, groceryTip, heatTip, rainTip, sampleGroceryTips, seasonTip, type Day } from "./tips-outside";

const day = (i: number, max: number, rain = 0): Day => ({ date: `2026-04-${10 + i}`, max, min: max - 8, rain });

describe("forecastSignals", () => {
  it("finds the first hot day and the hottest in the week", () => {
    const s = forecastSignals([day(0, 31), day(1, 33), day(2, 35), day(3, 37), day(4, 34), day(5, 30), day(6, 30)]);
    expect(s.heat).toEqual({ startsIn: 2, max: 37 });
    expect(s.rain).toBeNull();
  });
  it("finds heavy rain only in the next three days", () => {
    expect(forecastSignals([day(0, 28, 2), day(1, 28, 25), day(2, 28, 4)]).rain).toEqual({ startsIn: 1, mm: 25 });
    expect(forecastSignals([day(0, 28), day(1, 28), day(2, 28), day(3, 28, 40)]).rain).toBeNull();
  });
  it("says nothing on an ordinary week", () => {
    expect(forecastSignals(Array.from({ length: 7 }, (_, i) => day(i, 29, 1)))).toEqual({ heat: null, rain: null });
  });
});

describe("heatTip and rainTip", () => {
  it("only speaks about heat when the PG has ACs, and is bigger when ACs have failed before", () => {
    const base = { city: "Bengaluru", startsIn: 2, max: 36, acs: 5, acRepairs: 0, tenants: 20 };
    expect(heatTip({ ...base, acs: 0 })).toBeNull();
    expect(heatTip({ ...base, acRepairs: 3 })!.score).toBeGreaterThan(heatTip(base)!.score);
    expect(heatTip(base)!.kind).toBe("out");
  });
  it("is sure about tomorrow's rain and less sure about a distant forecast", () => {
    expect(rainTip({ city: "Pune", startsIn: 0, mm: 40, leaks: 0, tenants: 10 }).sure.n).toBe(3);
    expect(rainTip({ city: "Pune", startsIn: 3, mm: 40, leaks: 0, tenants: 10 }).sure.n).toBe(2);
  });
  it("names no source in anything shown", () => {
    const t = rainTip({ city: "Pune", startsIn: 1, mm: 40, leaks: 1, tenants: 10 });
    expect(JSON.stringify(t).toLowerCase()).not.toMatch(/open-meteo|imd|met office|government/);
  });
});

describe("seasonTip", () => {
  const base = { now: new Date("2026-04-20T10:00:00Z"), vacantBeds: 4, vacantRent: 30000, totalBeds: 20, pgMonthlyRent: 150000 };
  it("speaks in the weeks before June when beds are empty", () => {
    const t = seasonTip(base)!;
    expect(t.kind).toBe("in");
    expect(t.head.vars?.weeks).toBe(6);
  });
  it("stays quiet in other months or with no empty bed", () => {
    expect(seasonTip({ ...base, now: new Date("2026-11-20T10:00:00Z") })).toBeNull();
    expect(seasonTip({ ...base, vacantBeds: 0 })).toBeNull();
  });
});

describe("groceryTip", () => {
  const base = { veg: "ONION" as const, paidKg: 78, kg: 30, buys: 2, wholesaleKg: 50, shopLow: 63, shopHigh: 71, near: false, tenants: 22, pgMonthlyRent: 150000 };
  it("speaks when the PG pays clearly more than a fair shop price, and shows both prices", () => {
    const t = groceryTip(base)!;
    // (78 - 71) x 30 kg over two months = 105 a month: too small to matter
    expect(t).toBeNull();
    const big = groceryTip({ ...base, paidKg: 95, kg: 120, buys: 8 })!;
    expect(big.amount).toEqual({ money: 1440 });
    expect(big.ahead).toEqual({ key: "tpGroceryWholesale", vars: { wholesale: 50 } });
    expect(big.head.vars).toMatchObject({ paid: 95, low: 63, high: 71 });
    expect(big.kind).toBe("out");
  });
  it("stays quiet when the price paid is fair", () => {
    expect(groceryTip({ ...base, paidKg: 70 })).toBeNull();
    expect(groceryTip({ ...base, paidKg: 75, kg: 300 })).toBeNull(); // within 10% of the top of the range
  });
  it("says when the market price comes from nearby states, and names no one", () => {
    const t = groceryTip({ ...base, paidKg: 95, kg: 120, near: true })!;
    expect(t.sure.note.key).toBe("tsMandiNear");
    expect(JSON.stringify(t.share)).not.toMatch(/data\.gov|mandi|agmarknet/i);
  });
});

describe("sampleGroceryTips", () => {
  it("gives onion and tur dal cards from the assumed wholesale prices, and none for a veg that has a real card", () => {
    const all = sampleGroceryTips({}, { tenants: 22, pgMonthlyRent: 150000 });
    expect(all.map((t) => t.id)).toEqual(["sample-grocery-ONION", "sample-grocery-TUR_DAL"]);
    expect(all[0].ahead?.vars).toMatchObject({ wholesale: 44 });
    expect(all[1].ahead?.vars).toMatchObject({ wholesale: 118 });
    expect(sampleGroceryTips({}, { tenants: 22, pgMonthlyRent: 150000 }, ["ONION"]).map((t) => t.id)).toEqual(["sample-grocery-TUR_DAL"]);
  });
  it("uses today's wholesale price when there is one", () => {
    expect(sampleGroceryTips({ ONION: { perKg: 30, near: true } }, { tenants: 22, pgMonthlyRent: 150000 })[0].ahead?.vars).toMatchObject({ wholesale: 30 });
  });
});
