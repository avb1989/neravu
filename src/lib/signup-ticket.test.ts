import { describe, expect, it } from "vitest";
import { readTicket, signTicket } from "./signup-ticket";

const t = { phone: "98450 12345", phoneKey: "9845012345", email: "a@ex.com", verified: true, lang: "en" };
describe("sign-up ticket", () => {
  it("is read back as it was signed", () => {
    expect(readTicket(signTicket(t))).toEqual(t);
  });
  it("is refused when changed, made up, empty or old", () => {
    const good = signTicket(t, 1000);
    const [body, sig] = good.split(".");
    const forged = Buffer.from(JSON.stringify({ ...t, phoneKey: "9999999999", exp: 9e15 })).toString("base64url");
    expect(readTicket(`${forged}.${sig}`, 2000)).toBeNull();
    expect(readTicket(`${body}.x`, 2000)).toBeNull();
    expect(readTicket("", 2000)).toBeNull();
    expect(readTicket(undefined)).toBeNull();
    expect(readTicket(good, 1000 + 31 * 60 * 1000)).toBeNull();
    expect(readTicket(good, 2000)).not.toBeNull();
  });
});
