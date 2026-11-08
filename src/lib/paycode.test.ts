import { describe, expect, it } from "vitest";
import { taggedAmount, taggedRupees } from "./paycode";

describe("tagged amounts", () => {
  it("formats the tagged amount", () => {
    expect(taggedAmount(8500, 37)).toBe("8500.37");
    expect(taggedAmount(8500, 5)).toBe("8500.05");
    expect(taggedAmount(8500, null)).toBe("8500.00");
    expect(taggedRupees(18500, 7)).toBe("₹18,500.07");
    expect(taggedRupees(7998, 52)).toBe("₹7,998.52");
  });
});
