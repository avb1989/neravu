import { describe, expect, it } from "vitest";
import { batchTotals, matchRegister, registerFromRows, stayFlags, type StayClaim, type StayContext } from "./stay-review";

const today = new Date("2026-11-25");
const ctx = (o: Partial<StayContext> = {}): StayContext => ({ tenantIds: new Set(), tenantPhones: new Set(), waitingIds: new Map(), waitingPhones: new Map(), today, ...o });
const claim = (o: Partial<StayClaim> = {}): StayClaim => ({ id: "1", name: "Meera Shah", phone: "9876543210", idNumber: "234567890124", roomNumber: "101", bedLabel: "A", listedRent: 8000, rent: 8000, deposit: 16000, moveInDate: new Date("2025-03-10"), ...o });

describe("stayFlags", () => {
  it("has no flag for a normal claim", () => expect(stayFlags(claim(), ctx())).toEqual([]));
  it("flags an ID or phone that already exists", () => {
    const f = stayFlags(claim(), ctx({ tenantIds: new Set(["234567890124"]), tenantPhones: new Set(["9876543210"]) })).map((x) => x.key);
    expect(f).toEqual(["dupId", "dupPhone"]);
  });
  it("flags the same ID sent twice", () => expect(stayFlags(claim(), ctx({ waitingIds: new Map([["234567890124", 2]]) })).map((x) => x.key)).toEqual(["dupId"]));
  it("flags rent that is not the room's rent, with both figures", () => expect(stayFlags(claim({ rent: 6500 }), ctx())).toEqual([{ key: "rentDiffers", params: { rent: 6500, listed: 8000 } }]));
  it("flags a missing or very large deposit", () => {
    expect(stayFlags(claim({ deposit: 0 }), ctx()).map((x) => x.key)).toEqual(["depositOdd"]);
    expect(stayFlags(claim({ deposit: 60000 }), ctx()).map((x) => x.key)).toEqual(["depositOdd"]);
  });
  it("flags a since-date in the future or older than 10 years", () => {
    expect(stayFlags(claim({ moveInDate: new Date("2027-01-01") }), ctx()).map((x) => x.key)).toEqual(["sinceBad"]);
    expect(stayFlags(claim({ moveInDate: new Date("2010-01-01") }), ctx()).map((x) => x.key)).toEqual(["sinceBad"]);
  });
  it("flags an ID that was not read", () => expect(stayFlags(claim({ idNumber: null }), ctx()).map((x) => x.key)).toEqual(["idUnread"]));
});

describe("batchTotals", () => {
  it("adds up what the manager compares with the register", () => expect(batchTotals([{ rent: 8000, deposit: 16000 }, { rent: 6500, deposit: 10000 }])).toEqual({ count: 2, rent: 14500, deposit: 26000 }));
});

describe("registerFromRows", () => {
  it("finds the header below some title rows, with common column names", () => {
    const r = registerFromRows([["Banyan Nest register"], [], ["Room No", "Bed", "Tenant Name", "Monthly Rent", "Advance"], ["101", "A", "Meera Shah", "₹8,000", "16,000"], ["101", "B", "Kavya", "8000", ""]]);
    expect(r).toEqual({ rows: [{ room: "101", bed: "A", name: "Meera Shah", rent: 8000, deposit: 16000 }, { room: "101", bed: "B", name: "Kavya", rent: 8000, deposit: null }] });
  });
  it("says when there is no header or no rent column", () => {
    expect(registerFromRows([["a", "b"], ["c", "d"]])).toEqual({ error: "noHeader" });
    expect(registerFromRows([["Room", "Name"], ["101", "Meera"]])).toEqual({ error: "noRent" });
  });
});

describe("matchRegister", () => {
  const reg = [
    { room: "101", bed: "A", name: "Meera S", rent: 8000, deposit: 16000 },
    { room: "101", bed: "B", name: "Kavya", rent: 8000, deposit: 16000 },
    { room: "102", bed: "A", name: "Zoya", rent: 7000, deposit: 14000 },
  ];
  it("matches by room and bed, finds differences and people not in the register", () => {
    const claims = [claim({ id: "a" }), claim({ id: "b", bedLabel: "B", name: "Kavya", rent: 6500 }), claim({ id: "c", roomNumber: "205", name: "Ravi" })];
    const { matches, notClaimed } = matchRegister(reg, claims);
    expect(matches[0]).toMatchObject({ id: "a", status: "MATCH" });
    expect(matches[1]).toMatchObject({ id: "b", status: "DIFF", diffs: ["rent"], reg: { rent: 8000 } });
    expect(matches[2]).toEqual({ id: "c", status: "MISSING" });
    expect(notClaimed.map((r) => r.name)).toEqual(["Zoya"]);
  });
  it("tells when the name in the register is a different person in that bed", () => {
    const { matches } = matchRegister(reg, [claim({ name: "Priya" })]);
    expect(matches[0]).toMatchObject({ status: "DIFF", diffs: ["name"] });
  });
  it("uses room and first name when the register has no bed column", () => {
    const { matches } = matchRegister([{ room: "Room 101", bed: "", name: "Meera Shah", rent: 8000, deposit: null }], [claim()]);
    expect(matches[0]).toMatchObject({ status: "MATCH" });
  });
});
