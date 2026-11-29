import { describe, expect, it } from "vitest";
import { withTile } from "./push-target";

describe("where a tapped alert opens", () => {
  const link = "https://neravupg.com/pay/abc123";
  it("opens the tile the message is about", () => {
    expect(withTile("rent-reminder", link)).toBe(`${link}#pay`);
    expect(withTile("receipt", link)).toBe(`${link}#receipts`);
    expect(withTile("refund-paid", link)).toBe(`${link}#deposit`);
    expect(withTile("moveout-reminder", link)).toBe(`${link}#leave`);
    expect(withTile("agreement-changed", link)).toBe(`${link}#agreement`);
    expect(withTile("repair-updates", link)).toBe(`${link}#problem`);
    expect(withTile("announcement", link)).toBe(`${link}#notices`);
  });
  it("keeps a tile that is already named, and leaves other links and flows alone", () => {
    expect(withTile("receipt", `${link}#problem`)).toBe(`${link}#problem`);
    expect(withTile("welcome", link)).toBe(link);
    expect(withTile("receipt", "https://neravupg.com/dashboard")).toBe("https://neravupg.com/dashboard");
    expect(withTile("receipt", undefined)).toBeUndefined();
  });
});
