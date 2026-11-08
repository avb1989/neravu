import { describe, expect, it } from "vitest";
import { CAPACITY, OFFSETS, fmtAmount, matchAmount, payItems, pickOffset } from "./payamount";

const none = () => ({ open: new Set<number>(), recent: new Set<number>(), mine: new Set<number>() });
const at = (d: string) => new Date(`${d}T00:00:00Z`);

describe("pay amounts", () => {
  it("one tenant can go 296 months (about 24 years) without the same exact amount", () => {
    expect(CAPACITY).toBe(296);
    expect(OFFSETS).not.toContain(0);
    expect(Math.min(...OFFSETS)).toBe(-148);
    expect(Math.max(...OFFSETS)).toBe(148);
    const mine = new Set<number>();
    for (let m = 0; m < CAPACITY; m++) {
      const d = pickOffset(8000, { ...none(), mine })!;
      expect(mine.has(800000 + d)).toBe(false);
      mine.add(800000 + d);
    }
    expect(mine.size).toBe(296);
    expect(pickOffset(8000, { ...none(), mine })).toBeNull(); // only now is the tenant out of amounts
  });
  it("the tags cancel out on average", () => {
    expect(OFFSETS.reduce((a, b) => a + b, 0)).toBe(0);
  });
  it("never gives an amount someone else can still pay, or used lately", () => {
    const open = new Set(OFFSETS.filter((d) => d < 100).map((d) => 800000 + d));
    for (let i = 0; i < 50; i++) expect(pickOffset(8000, { ...none(), open })!).toBeGreaterThanOrEqual(100);
    const t = { open: new Set<number>(), recent: new Set(OFFSETS.filter((d) => d !== 7).map((d) => 800000 + d)), mine: new Set<number>() };
    expect(pickOffset(8000, t)).toBe(7);
  });
  it("relaxes recent first, then open, but never the tenant's own", () => {
    const all = new Set(OFFSETS.map((d) => 500000 + d)); // amounts around ₹5,000
    expect(pickOffset(5000, { open: new Set(), recent: all, mine: new Set() })).not.toBeNull();
    expect(pickOffset(5000, { open: all, recent: all, mine: new Set() })).not.toBeNull();
    expect(pickOffset(5000, { open: new Set(), recent: new Set(), mine: all })).toBeNull();
  });
  it("tiny dues are not tagged", () => {
    expect(pickOffset(1, none())).toBeNull();
    const d = pickOffset(2, none())!;
    expect(2 * 100 + d).toBeGreaterThanOrEqual(100);
  });
  it("formats and matches", () => {
    expect(fmtAmount(799852)).toBe("7998.52");
    expect(fmtAmount(800005)).toBe("8000.05");
    const rows = [
      { tenantId: "a", amountPaise: 799852, status: "OPEN", issuedAt: at("2026-11-01") },
      { tenantId: "b", amountPaise: 800011, status: "OPEN", issuedAt: at("2026-11-01") },
      { tenantId: "c", amountPaise: 800011, status: "PAID", issuedAt: at("2026-09-01") },
    ];
    expect(matchAmount(rows, 799852)?.tenantId).toBe("a");
    expect(matchAmount(rows, 800011)?.tenantId).toBe("b"); // the open one wins over an old paid one
    expect(matchAmount(rows, 800099)).toBeNull();
    expect(matchAmount([...rows, { tenantId: "d", amountPaise: 799852, status: "OPEN", issuedAt: at("2026-11-02") }], 799852)).toBeNull(); // two people: the owner decides
  });

  it("one month owed: one amount. Several: the oldest month first, then everything", () => {
    const d = (s: string) => new Date(`${s}T00:00:00Z`);
    expect(payItems([], 0)).toEqual([]);
    expect(payItems([{ dueDate: d("2026-11-05"), open: 8000 }], 8000)).toEqual([{ label: "ALL", rupees: 8000 }]);
    const two = [{ dueDate: d("2026-11-05"), open: 8000 }, { dueDate: d("2026-11-20"), open: 630 }, { dueDate: d("2026-12-05"), open: 8000 }];
    expect(payItems(two, 16630)).toEqual([{ label: "2026-11", rupees: 8630 }, { label: "ALL", rupees: 16630 }]);
    // figures that do not add up (a discount charge): just one amount for what is owed
    expect(payItems(two, 15000)).toEqual([{ label: "ALL", rupees: 15000 }]);
  });
});
