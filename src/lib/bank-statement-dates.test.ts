import { describe, expect, it } from "vitest";
import { findDate, statementCoverage, statementCovers, statementFromRows } from "./bank-statement";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("statement dates", () => {
  it("reads the common ways banks write a date", () => {
    expect(iso(findDate("15/11/2026 UPI/CR/412345678901/X 7000.00"))).toBe("2026-11-15");
    expect(iso(findDate("15-11-26,UPI,500"))).toBe("2026-11-15");
    expect(iso(findDate("2026-11-15 credit"))).toBe("2026-11-15");
    expect(iso(findDate("15 Nov 2026 NEFT"))).toBe("2026-11-15");
    expect(iso(findDate("15-Nov-26 NEFT"))).toBe("2026-11-15");
    expect(iso(findDate("15.11.2026 IMPS"))).toBe("2026-11-15");
  });
  it("ignores long numbers and amounts", () => {
    expect(findDate("UPI/CR/412345678901/X 7000.50")).toBeNull();
    expect(findDate("1,234.50 12.50")).toBeNull();
    expect(findDate("31/02/2026")).toBeNull();
  });
  it("finds the first and last date of a statement", () => {
    const st = statementFromRows([["Date", "Narration", "Credit"], ["10/11/2026", "UPI/CR/1", "100.00"], ["15/11/2026", "UPI/CR/2", "200.00"], ["12/11/2026", "x", ""]]);
    const c = statementCoverage(st)!;
    expect(iso(c.first)).toBe("2026-11-10");
    expect(iso(c.last)).toBe("2026-11-15");
  });
  it("no readable dates means no coverage", () => {
    expect(statementCoverage(statementFromRows([["Narration", "Credit"], ["UPI/CR/1", "100.00"]]))).toBeNull();
  });
  it("a payment is only judged when the statement covers its day and goes past it", () => {
    const c = { first: d("2026-11-01"), last: d("2026-11-15") };
    expect(statementCovers(c, d("2026-11-10"))).toBe(true);
    expect(statementCovers(c, d("2026-11-14"))).toBe(true);
    expect(statementCovers(c, d("2026-11-15"))).toBe(false); // the statement stops on that day
    expect(statementCovers(c, d("2026-11-18"))).toBe(false); // after the statement
    expect(statementCovers(c, d("2026-10-30"))).toBe(false); // before it
    expect(statementCovers(null, d("2026-11-10"))).toBe(false);
  });
});
