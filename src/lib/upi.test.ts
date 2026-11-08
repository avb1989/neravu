import { describe, expect, it } from "vitest";
import { isIos, upiAppLinks, upiLink } from "./upi";

const o = { upiId: "pg@okbank", name: "Sunrise PG", amount: "6999.77", note: "Rent Ravi" };

describe("upi links", () => {
  it("makes the generic link and one link per UPI app with the same payment", () => {
    const q = upiLink(o).slice("upi://pay?".length);
    const apps = upiAppLinks(o);
    expect(apps.map((a) => a.key)).toEqual(["gpay", "phonepe", "paytm", "bhim"]);
    for (const a of apps) {
      expect(a.href.endsWith(q)).toBe(true);
      expect(a.href.startsWith("upi://")).toBe(false);
    }
    expect(q).toContain("pa=pg%40okbank");
    expect(q).toContain("am=6999.77");
  });
  it("tells an iPhone from an Android phone", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).toBe(true);
    expect(isIos("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120")).toBe(false);
    expect(isIos(null)).toBe(false);
  });
});
