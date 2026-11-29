import { describe, expect, it } from "vitest";
import { checkExistingStay } from "./join-existing";

const asOf = new Date(Date.UTC(2026, 10, 25));
const free = new Set(["bed1", "bed2"]);
const ok = { bedId: "bed1", moveIn: "2025-06-01" };
const register = { rent: 8000, advance: 4000, refundable: 2000 };
const none = { rent: null, advance: null, refundable: null };

describe("someone who already lives here fills the Join form", () => {
  it("takes the rent, the deposit and the refund from the PG's register, not from the person", () => {
    const r = checkExistingStay(ok, free, asOf, register);
    // What Neravu holds and gives back is the refund expected.
    expect("value" in r && r.value).toMatchObject({ bedId: "bed1", claimedRent: 8000, claimedDeposit: 2000 });
  });
  it("anything typed over a figure the PG has set is ignored", () => {
    const r = checkExistingStay({ ...ok, rent: 1, advance: 1, refundable: 0 }, free, asOf, register);
    expect("value" in r && r.value).toMatchObject({ claimedRent: 8000, claimedDeposit: 2000 });
  });
  it("with only a deposit known, that is what is held", () => {
    const r = checkExistingStay(ok, free, asOf, { rent: 8000, advance: 4000, refundable: null });
    expect("value" in r && r.value.claimedDeposit).toBe(4000);
  });
  it("leaves the deposit unset when neither the PG nor the person gives one", () => {
    const r = checkExistingStay(ok, free, asOf, { rent: 8000, advance: null, refundable: null });
    expect("value" in r && r.value.claimedDeposit).toBeNull();
  });
  it("refuses a bed that is not free in this PG", () => {
    expect(checkExistingStay({ ...ok, bedId: "bed9" }, free, asOf, register)).toEqual({ error: "errJoinBed" });
    expect(checkExistingStay({ ...ok, bedId: "" }, free, asOf, register)).toEqual({ error: "errJoinBed" });
  });
  it("refuses a date in the future or no date", () => {
    expect(checkExistingStay({ ...ok, moveIn: "2026-12-30" }, free, asOf, register)).toEqual({ error: "errMoveIn" });
    expect(checkExistingStay({ ...ok, moveIn: "" }, free, asOf, register)).toEqual({ error: "errMoveIn" });
    expect(checkExistingStay({ ...ok, moveIn: "1980-01-01" }, free, asOf, register)).toEqual({ error: "errMoveIn" });
  });
  it("takes a figure from the person only when the PG has not set it", () => {
    const r = checkExistingStay({ ...ok, rent: 7500, advance: 3000, refundable: 1500 }, free, asOf, none);
    expect("value" in r && r.value).toMatchObject({ claimedRent: 7500, claimedDeposit: 1500 });
    const mixed = checkExistingStay({ ...ok, rent: 7500, advance: 3000, refundable: 1500 }, free, asOf, { rent: 8000, advance: 4000, refundable: null });
    expect("value" in mixed && mixed.value).toMatchObject({ claimedRent: 8000, claimedDeposit: 1500 });
  });
  it("refuses a refund bigger than the deposit", () => {
    expect(checkExistingStay({ ...ok, advance: 2000, refundable: 3000 }, free, asOf, { rent: 8000, advance: null, refundable: null })).toEqual({ error: "errRefundMore" });
  });
  it("refuses a room with no rent set when the person gives none either", () => {
    expect(checkExistingStay(ok, free, asOf, { ...register, rent: null })).toEqual({ error: "errMonthlyRent" });
    expect(checkExistingStay(ok, free, asOf, { ...register, rent: 0 })).toEqual({ error: "errMonthlyRent" });
    expect(checkExistingStay({ ...ok, rent: 0 }, free, asOf, none)).toEqual({ error: "errMonthlyRent" });
  });
});
