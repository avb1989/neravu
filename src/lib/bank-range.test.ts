import { describe, expect, it } from "vitest";
import { bankCheckRange } from "./bank-range";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("bank check range", () => {
  it("is one day before the earliest and one day after the latest waiting payment", () => {
    const r = bankCheckRange([d("2026-09-05"), d("2026-09-01"), d("2026-09-11"), d("2026-09-08")])!;
    expect(iso(r.from)).toBe("2026-08-31");
    expect(iso(r.to)).toBe("2026-09-12");
  });
  it("works for one payment", () => {
    const r = bankCheckRange([d("2026-12-05")])!;
    expect(iso(r.from)).toBe("2026-12-04");
    expect(iso(r.to)).toBe("2026-12-06");
  });
  it("is empty when nothing is waiting", () => {
    expect(bankCheckRange([])).toBeNull();
  });
});
