import { describe, expect, it } from "vitest";
import { checkExistingStay } from "./join-existing";

const asOf = new Date(Date.UTC(2026, 10, 25));
const free = new Set(["bed1", "bed2"]);
const ok = { bedId: "bed1", moveIn: "2025-06-01" };
const register = { rent: 8000, deposit: 2000 };

describe("someone who already lives here fills the Join form", () => {
  it("takes the rent and the deposit from the PG's register, not from the person", () => {
    const r = checkExistingStay(ok, free, asOf, register);
    expect("value" in r && r.value).toMatchObject({ bedId: "bed1", claimedRent: 8000, claimedDeposit: 2000 });
  });
  it("any rent or deposit typed into the form is ignored: the input has no place for them", () => {
    // The input type carries only the bed and the date; extra fields cannot change the result.
    const r = checkExistingStay({ ...ok, rent: "1", deposit: "0" } as never, free, asOf, register);
    expect("value" in r && r.value).toMatchObject({ claimedRent: 8000, claimedDeposit: 2000 });
  });
  it("leaves the deposit unset when the PG has not set one", () => {
    const r = checkExistingStay(ok, free, asOf, { rent: 8000, deposit: null });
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
  it("refuses a room whose rent is not set: the register has to say what is paid", () => {
    expect(checkExistingStay(ok, free, asOf, { rent: null, deposit: 2000 })).toEqual({ error: "errMonthlyRent" });
    expect(checkExistingStay(ok, free, asOf, { rent: 0, deposit: 2000 })).toEqual({ error: "errMonthlyRent" });
  });
});
