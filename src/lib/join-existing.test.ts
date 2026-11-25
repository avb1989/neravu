import { describe, expect, it } from "vitest";
import { checkExistingStay } from "./join-existing";

const asOf = new Date(Date.UTC(2026, 10, 25));
const free = new Set(["bed1", "bed2"]);
const ok = { bedId: "bed1", moveIn: "2025-06-01", rent: "8,000", deposit: "16000" };

describe("someone who already lives here fills the Join form", () => {
  it("accepts a free bed, a past date, a rent and a deposit", () => {
    const r = checkExistingStay(ok, free, asOf);
    expect("value" in r && r.value).toMatchObject({ bedId: "bed1", claimedRent: 8000, claimedDeposit: 16000 });
  });
  it("takes a blank deposit as none", () => {
    const r = checkExistingStay({ ...ok, deposit: "" }, free, asOf);
    expect("value" in r && r.value.claimedDeposit).toBe(0);
  });
  it("refuses a bed that is not free in this PG", () => {
    expect(checkExistingStay({ ...ok, bedId: "bed9" }, free, asOf)).toEqual({ error: "errJoinBed" });
    expect(checkExistingStay({ ...ok, bedId: "" }, free, asOf)).toEqual({ error: "errJoinBed" });
  });
  it("refuses a date in the future or no date", () => {
    expect(checkExistingStay({ ...ok, moveIn: "2026-12-30" }, free, asOf)).toEqual({ error: "errMoveIn" });
    expect(checkExistingStay({ ...ok, moveIn: "" }, free, asOf)).toEqual({ error: "errMoveIn" });
    expect(checkExistingStay({ ...ok, moveIn: "1980-01-01" }, free, asOf)).toEqual({ error: "errMoveIn" });
  });
  it("needs a sensible rent, and a number for the deposit", () => {
    for (const rent of ["", "0", "abc", "-5", "99999999999"]) expect(checkExistingStay({ ...ok, rent }, free, asOf), rent).toEqual({ error: "errMonthlyRent" });
    expect(checkExistingStay({ ...ok, deposit: "lots" }, free, asOf)).toEqual({ error: "errDeposit" });
  });
});
