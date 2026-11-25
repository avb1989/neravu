import { describe, expect, it } from "vitest";
import { cardSpec } from "./tip-card";
import { messages } from "./i18n/messages";
import { overDepositTip, emptyBedTip, repairTip, jobTip } from "./tips";
import { sampleGroceryTips, sampleOutsideTips } from "./tips-outside";

const all = [
  overDepositTip({ id: "a", name: "Imran", owed: 15000, deposit: 3750, monthlyRent: 7500, noticeInDays: null, pgMonthlyRent: 150000, tenants: 22 })!,
  emptyBedTip({ id: "b", room: "202", sharing: 2, days: 90, rent: 9000, totalBeds: 15, pgMonthlyRent: 150000, typicalGapDays: null })!,
  repairTip({ item: "AC", room: "A1", repairs: 3, spent: 11500, price: 38000, pct: 30, recent: 3, level: "watch", people: 2, sharedBy: false }),
  jobTip({ id: "c", title: "Clean the water tank", overdueDays: 40, everyDays: 90, cost: null, people: 20, risk: 4, pgMonthlyRent: 150000 })!,
  ...sampleGroceryTips({}, { tenants: 22, pgMonthlyRent: 150000 }),
  ...sampleOutsideTips(),
];

describe("cardSpec", () => {
  it("gives every tip one category and two or three bullets, all of them written in four languages", () => {
    for (const t of all) {
      const c = cardSpec(t);
      expect(c.bullets.length, t.id).toBeGreaterThanOrEqual(2);
      expect(c.bullets.length, t.id).toBeLessThanOrEqual(3);
      for (const k of [c.cat, ...c.bullets.map((b) => b.key)]) {
        const m = (messages as Record<string, Record<string, string> | undefined>)[k];
        expect(m, `${t.id}: ${k}`).toBeTruthy();
        for (const l of ["en", "kn", "te", "hi"]) expect(m?.[l], `${k} ${l}`).toBeTruthy();
      }
    }
  });
  it("never puts a name or a room number in a bullet", () => {
    for (const t of all) {
      const vars = JSON.stringify(cardSpec(t).bullets.map((b) => b.vars ?? {}));
      expect(vars).not.toMatch(/Imran|A1|202/);
    }
  });
});
