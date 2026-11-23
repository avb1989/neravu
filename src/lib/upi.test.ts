import { describe, expect, it } from "vitest";
import { isIos, parseUpiQr, upiAppLinks, upiLink } from "./upi";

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
  it("writes the amount with two decimals and adds a transaction reference", () => {
    const l = upiLink({ ...o, amount: 7000, ref: "NV-700000 ab12" });
    expect(l).toContain("am=7000.00");
    expect(l).toContain("tr=NV700000ab12");
    expect(upiLink(o)).not.toContain("tr=");
  });
  it("tells an iPhone from an Android phone", () => {
    expect(isIos("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15")).toBe(true);
    expect(isIos("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/120")).toBe(false);
    expect(isIos(null)).toBe(false);
  });
});

describe("parseUpiQr", () => {
  it("reads the UPI ID and name from a UPI payment QR", () => {
    const r = parseUpiQr("upi://pay?pa=shop123@unitype&pn=A%20B%20%20C&cu=INR&sig=abc");
    expect(r?.upiId).toBe("shop123@unitype");
    expect(r?.name).toBe("A B C");
  });
  it("refuses anything that is not a upi://pay QR", () => {
    expect(parseUpiQr("https://example.com/pay")).toBeNull();
    expect(parseUpiQr("upi://mandate?pa=a@b")).toBeNull();
    expect(parseUpiQr("upi://pay?pn=NoId")).toBeNull();
    expect(parseUpiQr("upi://pay?pa=not an id")).toBeNull();
    expect(parseUpiQr("upi://pay?pa=a@b&x=" + "z".repeat(1100))).toBeNull();
  });
});
