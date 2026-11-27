import { describe, expect, it } from "vitest";
import { TIP_PUSH_VARIANTS, pickTips, tipKind, tipVars } from "./tip-push-rules";
import type { Tip } from "./tips";

const tip = (id: string, level: Tip["level"], rank = 1, extra: Partial<Tip> = {}): Tip =>
  ({ id, level, rank, score: rank, kind: "in", head: { key: "x" }, amount: { money: 5000 }, amountLabel: { key: "y" }, factors: [], sure: { n: 3, note: { key: "z" } }, action: { key: "a" }, share: { key: "s" }, ...extra }) as Tip;
const DAY = 24 * 3600_000;
const now = new Date("2026-11-27T05:00:00Z");

describe("PG tip alerts", () => {
  it("sends only big and medium tips, never small ones or examples", () => {
    const got = pickTips([tip("over-1", "BIG"), tip("empty-1", "MEDIUM"), tip("job-1", "SMALL"), tip("sample-ac", "BIG", 1, { sample: true })], new Map(), now);
    expect(got.map((g) => g.tip.id).sort()).toEqual(["empty-1", "over-1"]);
  });
  it("sends a tip at most every 3 days", () => {
    const t = [tip("over-1", "BIG")];
    expect(pickTips(t, new Map([["over-1", { lastAt: new Date(now.getTime() - 1 * DAY), sends: 1 }]]), now)).toHaveLength(0);
    expect(pickTips(t, new Map([["over-1", { lastAt: new Date(now.getTime() - 2.5 * DAY), sends: 1 }]]), now)).toHaveLength(0);
    expect(pickTips(t, new Map([["over-1", { lastAt: new Date(now.getTime() - 3 * DAY), sends: 1 }]]), now)).toHaveLength(1);
    // a daily job that runs a few minutes early still sends on the third day
    expect(pickTips(t, new Map([["over-1", { lastAt: new Date(now.getTime() - 3 * DAY + 600_000), sends: 1 }]]), now)).toHaveLength(1);
  });
  it("sends at most 2 a day: never-sent tips first (strongest first), then the one that waited longest", () => {
    const tips = [tip("a", "MEDIUM", 1), tip("b", "BIG", 3), tip("c", "BIG", 2), tip("d", "MEDIUM", 2)];
    expect(pickTips(tips, new Map(), now).map((g) => g.tip.id)).toEqual(["b", "c"]);
    const last = new Map([["c", { lastAt: new Date(now.getTime() - 4 * DAY), sends: 1 }], ["d", { lastAt: new Date(now.getTime() - 9 * DAY), sends: 2 }]]);
    expect(pickTips([tip("c", "BIG", 2), tip("d", "MEDIUM", 2)], last, now).map((g) => g.tip.id)).toEqual(["d", "c"]);
    // a tip never sent beats one that has been sent before, whatever their strength
    expect(pickTips([tip("old", "BIG", 5), tip("new", "MEDIUM", 1)], new Map([["old", { lastAt: new Date(now.getTime() - 5 * DAY), sends: 1 }]]), now)[0].tip.id).toBe("new");
  });
  it("counts alerts already sent today against the 2, so repeating the run does not send more", () => {
    const tips = [tip("a", "BIG", 3), tip("b", "BIG", 2), tip("c", "BIG", 1)];
    const sent = new Map([["x", { lastAt: new Date(now.getTime() - 2 * 3600_000), sends: 1 }], ["y", { lastAt: new Date(now.getTime() - 3 * 3600_000), sends: 1 }]]);
    expect(pickTips(tips, sent, now)).toHaveLength(0);
    expect(pickTips(tips, new Map([["x", { lastAt: new Date(now.getTime() - 2 * 3600_000), sends: 1 }]]), now)).toHaveLength(1);
  });
  it("counts the sends so the wording changes each time", () => {
    const seen = [0, 1, 2, 3, 4].map((sends) => (sends % TIP_PUSH_VARIANTS) + 1);
    expect(seen).toEqual([1, 2, 3, 1, 2]);
    expect(pickTips([tip("over-1", "BIG")], new Map([["over-1", { lastAt: new Date(now.getTime() - 4 * DAY), sends: 4 }]]), now)[0].sends).toBe(4);
  });
  it("knows the kind of each tip and carries only an amount or a city, never a name", () => {
    expect(["over-t1", "empty-b1", "repair-AC-201", "job-j1", "heat-Bengaluru", "rain-Pune", "season-join", "grocery-ONION"].map(tipKind)).toEqual(["over", "empty", "repair", "job", "heat", "rain", "season", "grocery"]);
    expect(tipVars(tip("over-t1", "BIG", 1, { amount: { money: 4200.4 } }))).toEqual({ money: 4200, city: null });
    expect(tipVars(tip("heat-Hubballi", "BIG", 1, { amount: { text: { key: "d" } } }))).toEqual({ money: null, city: "Hubballi" });
    expect(tipVars(tip("job-j1", "BIG"))).toEqual({ money: null, city: null }); // a job tip never shows a figure
  });
});
