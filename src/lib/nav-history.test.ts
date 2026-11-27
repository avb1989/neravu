import { describe, expect, it } from "vitest";
import { hasPageBehind, nextNavIdx } from "./nav-history";

describe("nav trail", () => {
  it("the first page of a visit is 0 and each new page is one further", () => {
    let idx = nextNavIdx(undefined, null);
    expect(idx).toBe(0);
    idx = nextNavIdx(undefined, idx);
    expect(idx).toBe(1);
    idx = nextNavIdx(undefined, idx);
    expect(idx).toBe(2);
  });
  it("going back to a stamped page keeps its place", () => {
    expect(nextNavIdx(1, 2)).toBe(1);
    expect(nextNavIdx(0, 1)).toBe(0);
    expect(nextNavIdx(2, 0)).toBe(2); // forward again
  });
  it("ignores a state that is not a place", () => {
    expect(nextNavIdx("x", 3)).toBe(4);
    expect(nextNavIdx(-1, 3)).toBe(4);
    expect(nextNavIdx(1.5, 3)).toBe(4);
  });
  it("only a stamped page after the first has a page behind it", () => {
    expect(hasPageBehind({ nvIdx: 1 })).toBe(true);
    expect(hasPageBehind({ nvIdx: 0 })).toBe(false);
    expect(hasPageBehind({})).toBe(false);
    expect(hasPageBehind(null)).toBe(false);
  });
});
