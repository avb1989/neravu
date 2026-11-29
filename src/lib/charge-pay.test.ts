import { describe, expect, it } from "vitest";
import { chargeStates, openChargeStates } from "./charge-pay";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const ch = (id: string, type: string, amount: number, due: string, no: number) => ({ id, type, description: type, period: null, dueDate: d(due), amount, chargeNo: no });
const asOf = d("2026-12-01");

describe("every charge is paid on its own", () => {
  const charges = [ch("a", "RENT", 6000, "2026-11-05", 540), ch("b", "DEPOSIT", 14000, "2026-11-05", 541), ch("c", "ELECTRICITY", 800, "2026-11-20", 542)];
  it("gives each charge its own reference", () => {
    expect(chargeStates(charges, [], asOf).map((c) => c.ref)).toEqual(["R-540", "D-541", "E-542"]);
  });
  it("a payment settles only its own charge", () => {
    const s = chargeStates(charges, [{ chargeId: "b", amount: 14000 }], asOf);
    expect(s.map((c) => c.open)).toEqual([6000, 0, 800]);
  });
  it("part payments of one charge add up", () => {
    const s = chargeStates(charges, [{ chargeId: "a", amount: 2000 }, { chargeId: "a", amount: 1000 }], asOf);
    expect(s[0].paid).toBe(3000);
    expect(s[0].open).toBe(3000);
  });
  it("older payments not tied to a charge go to the oldest charges first", () => {
    const s = chargeStates(charges, [{ chargeId: null, amount: 7000 }], asOf);
    expect(s.map((c) => c.open)).toEqual([0, 13000, 800]);
  });
  it("more than a charge is accepted as it is: the extra goes to the oldest charges still open", () => {
    const s = chargeStates(charges, [{ chargeId: "a", amount: 7000 }], asOf);
    expect(s.map((c) => c.open)).toEqual([0, 13000, 800]);
    const big = chargeStates(charges, [{ chargeId: "c", amount: 15000 }], asOf);
    expect(big.map((c) => c.open)).toEqual([0, 5800, 0]); // 800 pays E, the other 14,200 pays R (6,000) and then 8,200 of D
  });
  it("refunds and charges not yet due do not count", () => {
    const later = [...charges, ch("d", "RENT", 6000, "2027-01-05", 543)];
    expect(chargeStates(later, [{ chargeId: null, amount: -500 }], asOf)).toHaveLength(3);
  });
  it("lists only what is still open, oldest first", () => {
    expect(openChargeStates(charges, [{ chargeId: "a", amount: 6000 }], asOf).map((c) => c.ref)).toEqual(["D-541", "E-542"]);
  });
});
