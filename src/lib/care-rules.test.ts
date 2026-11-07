import { describe, expect, it } from "vitest";
import { amountIn, billStateFor, careOptions, guessCare, joinLines, missedInARow, parseCareRead, proofFor, type CareRead } from "./care-rules";
import { parseDateInput } from "./dates";

const read = (r: Partial<CareRead>): CareRead => ({
  kind: "other",
  what: null,
  amount: null,
  vendor: null,
  date: null,
  serviceId: null,
  checklistId: null,
  assetId: null,
  nextDate: null,
  dateKind: null,
  ...r,
});
const d = (s: string) => parseDateInput(s)!;

describe("guessCare", () => {
  it("a bill for a known service is that service, with the bill amount", () => {
    expect(guessCare(read({ kind: "bill", serviceId: "j1", amount: 950 }))).toEqual({ kind: "SERVICE", jobId: "j1", amount: 950, isBill: true, nextDate: null });
  });
  it("a photo of work for a service keeps the typed amount and is not a bill", () => {
    expect(guessCare(read({ kind: "work", serviceId: "j1", amount: 1500 }))).toMatchObject({ kind: "SERVICE", amount: 1500, isBill: false });
  });
  it("a service tag sets the next date", () => {
    expect(guessCare(read({ kind: "tag", serviceId: "j1", nextDate: "2027-11-01", dateKind: "service" }))).toMatchObject({ nextDate: "2027-11-01" });
  });
  it("a warranty or AMC tag updates the equipment", () => {
    expect(guessCare(read({ kind: "tag", assetId: "a1", nextDate: "2027-11-01", dateKind: "amc" }))).toEqual({ kind: "EQUIPMENT", assetId: "a1", field: "amcUntil", date: "2027-11-01" });
    expect(guessCare(read({ kind: "tag", assetId: "a1", nextDate: "2027-11-01", dateKind: "warranty" }))).toMatchObject({ field: "warrantyUntil" });
  });
  it("broken things are problems; plain bills are expenses; a cleaning photo is housekeeping", () => {
    expect(guessCare(read({ kind: "broken", what: "Room 3 geyser" }))).toEqual({ kind: "PROBLEM", title: "Room 3 geyser" });
    expect(guessCare(read({ kind: "bill", amount: 640 }))).toEqual({ kind: "EXPENSE", amount: 640, isBill: true });
    expect(guessCare(read({ kind: "work", checklistId: "c1" }))).toEqual({ kind: "HOUSEKEEPING", checklistId: "c1" });
  });
  it("anything unclear is asked, not guessed", () => {
    expect(guessCare(read({ kind: "work" }))).toBeNull();
    expect(guessCare(read({ kind: "other", serviceId: "j1" }))).toBeNull();
  });
});

describe("parseCareRead", () => {
  const codes = { S: ["job-a", "job-b"], C: ["ck-a"], E: ["eq-a"] };
  it("maps short codes back to ids and drops unknown ones", () => {
    const r = parseCareRead({ kind: "bill", service: "S2", checklist: "C9", equipment: "e1", amount: 950.4 }, codes);
    expect(r).toMatchObject({ kind: "bill", serviceId: "job-b", checklistId: null, assetId: "eq-a", amount: 950 });
  });
  it("rejects bad kinds, dates and amounts", () => {
    const r = parseCareRead({ kind: "hack", amount: -5, next_date: "2027-02-30", date_kind: "amc", service: "job-a" }, codes);
    expect(r).toMatchObject({ kind: "other", amount: null, nextDate: null, dateKind: null, serviceId: null });
    expect(parseCareRead(null, codes).kind).toBe("other");
  });
});

describe("proof and bills", () => {
  it("labels proof by what was sent", () => {
    expect(proofFor(true, true)).toBe("BILL");
    expect(proofFor(true, false)).toBe("PHOTO");
    expect(proofFor(false, false)).toBe("TAP");
  });
  it("chases a bill only when money was paid without one", () => {
    expect(billStateFor(1500, false)).toBe("NEEDED");
    expect(billStateFor(1500, true)).toBeNull();
    expect(billStateFor(null, false)).toBeNull();
  });
});

describe("careOptions", () => {
  it("checklists first, then late and due services, then Expense only and Something broken; at most 10", () => {
    const asOf = d("2026-11-07");
    const jobs = Array.from({ length: 12 }, (_, i) => ({ id: `j${i}`, title: `Job ${i}`, nextDue: d(`2026-11-${String(10 + i).padStart(2, "0")}`), remindDays: 0, vendorName: null, vendorPhone: null }));
    jobs[5].nextDue = d("2026-11-01"); // late
    const opts = careOptions([{ id: "c1", title: "Daily" }], jobs, asOf);
    expect(opts.length).toBe(10);
    expect(opts[0]).toBe("h:c1");
    expect(opts[1]).toBe("s:j5");
    expect(opts.slice(-2)).toEqual(["x", "p"]);
  });
});

describe("helpers", () => {
  it("missedInARow counts only days the checklist existed", () => {
    const asOf = d("2026-11-07");
    expect(missedInARow(new Set(), asOf, 3, d("2026-11-01"))).toBe(true);
    expect(missedInARow(new Set(["2026-11-05"]), asOf, 3, d("2026-11-01"))).toBe(false);
    expect(missedInARow(new Set(), asOf, 3, d("2026-11-05"))).toBe(false);
  });
  it("joinLines keeps template values on one line and short", () => {
    expect(joinLines(["a", "b"])).toBe("a • b");
    expect(joinLines(["x".repeat(500), "y".repeat(500)], 900).endsWith("…")).toBe(true);
  });
  it("amountIn finds rupees in a short message", () => {
    expect(amountIn("tank cleaning ho gaya 1500")).toBe(1500);
    expect(amountIn("₹1,500 paid")).toBe(1500);
    expect(amountIn("done")).toBeNull();
  });
});
