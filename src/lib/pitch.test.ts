import { describe, expect, it } from "vitest";
import { PITCH_DEFAULTS, cleanPitchInputs, computePitch } from "./pitch";

const full = { ...PITCH_DEFAULTS, beds: 60, occupied: 51, rent: 8000, pendingRent: 8000, elecLost: 3000, leavers: 3, emptyDays: 15, cashPct: 30, chased: 10 };
const by = (r: ReturnType<typeof computePitch>) => Object.fromEntries([...r.moneyLines, ...r.hourLines].map((l) => [l.key, l]));

describe("pitch calculator", () => {
  it("works out a 60-bed PG from the five basic answers plus the optional ones", () => {
    const r = computePitch(full);
    expect(r.rentRoll).toBe(408000);
    const l = by(r);
    expect(l.rent.rupees).toBe(4000); // half of the pending 8,000
    expect(l.elec.rupees).toBe(2400); // 80% of 3,000
    expect(l.cash.rupees).toBe(979); // 30% cash x 1% lost x 80% stopped
    expect(l.vacancy.rupees).toBe(3000); // 3 leavers x 15 days x 8000/30 x 25%
    expect(r.money).toBe(10379);
    expect(r.perYear).toBe(10379 * 12);
    expect(l.remind.hours).toBe(0.6); // 10 tenants x 5 min x 70% = 35 minutes
  });
  it("the five basic answers alone give a smaller, honest figure: optional lines are left out", () => {
    const r = computePitch({ ...PITCH_DEFAULTS });
    const l = by(r);
    expect(l.cash.rupees).toBe(0);
    expect(l.vacancy.rupees).toBe(0);
    expect(l.remind.hours).toBe(0);
    expect(r.money).toBe(4000 + 2400);
  });
  it("hours stay hours unless the owner values an hour; money and time are never added silently", () => {
    expect(computePitch(full).timeValue).toBeNull();
    const r = computePitch({ ...full, hourValue: 200 });
    expect(r.timeValue).toBe(Math.round(r.hours * 200));
    expect(r.perYear).toBe(r.money * 12);
  });
  it("vacancy can never claim more than the empty beds really cost", () => {
    const r = computePitch({ ...full, beds: 51, occupied: 51 });
    expect(by(r).vacancy.rupees).toBe(0);
    const small = computePitch({ ...full, beds: 52, occupied: 51, leavers: 40, emptyDays: 90 });
    expect(by(small).vacancy.rupees).toBeLessThanOrEqual(8000);
  });
  it("keeps answers possible and cleans junk", () => {
    const i = cleanPitchInputs({ beds: "40", occupied: "90", rent: "₹9,000", pendingRent: "99999999", elecLost: "abc", leavers: "99", chased: "500" });
    expect(i.occupied).toBe(40);
    expect(i.pendingRent).toBe(40 * 9000);
    expect(i.elecLost).toBe(0);
    expect(i.leavers).toBe(40);
    expect(i.chased).toBe(40);
    expect(cleanPitchInputs({ beds: "" }).beds).toBe(40);
    expect(cleanPitchInputs({}).leavers).toBe(0); // blank optional means not answered
    expect(computePitch(i).money).toBeGreaterThanOrEqual(0);
  });
  it("opens pitches saved with the older, longer form", () => {
    const i = cleanPitchInputs({ beds: 60, rent: 8000, occupancy: 85, unpaidPct: 2, elecLost: 3000, cashPct: 30, leavers: 3, emptyDays: 15 });
    expect(i.occupied).toBe(51);
    expect(i.pendingRent).toBe(8160); // 2% of 408,000
  });
  it("an empty PG recovers no rent", () => {
    const r = computePitch({ ...full, occupied: 0, pendingRent: 5000 });
    expect(by(r).rent.rupees).toBe(0);
  });
});

import { cleanPains } from "./pitch";
describe("problems ticked in a pitch", () => {
  it("keeps known ones and the owner's own words, drops junk and repeats", () => {
    expect(cleanPains(["chase", "hacker", "custom:  Water   shortage ", "custom:water shortage", "custom:", "chase"])).toEqual(["chase", "custom:Water shortage"]);
  });
  it("keeps at most 10 of their own and shortens long ones", () => {
    const many = Array.from({ length: 15 }, (_, i) => `custom:Problem ${i}`);
    expect(cleanPains(many)).toHaveLength(10);
    expect(cleanPains([`custom:${"x".repeat(200)}`])[0]).toHaveLength("custom:".length + 80);
  });
});
