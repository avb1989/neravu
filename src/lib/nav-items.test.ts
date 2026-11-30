import { describe, expect, it } from "vitest";
import { BOTTOM, STAFF_BOTTOM, moreTiles } from "./nav-items";

describe("the More screen shows each screen once", () => {
  const owner = { owner: true, roles: [] };
  const staff = { owner: false, roles: [] };
  it("has no tile for anything on the bottom bar", () => {
    const hrefs = moreTiles(owner).map((n) => n.href);
    for (const b of BOTTOM) expect(hrefs).not.toContain(b.href);
    const staffHrefs = moreTiles(staff).map((n) => n.href);
    for (const b of STAFF_BOTTOM) expect(staffHrefs).not.toContain(b.href);
  });
  it("has no tile for a screen that opens from a button on another screen", () => {
    expect(moreTiles(owner).map((n) => n.href)).not.toContain("/auto-reminders");
  });
  it("lists every tile once, and still has the rest", () => {
    const hrefs = moreTiles(owner).map((n) => n.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toEqual(expect.arrayContaining(["/complaints", "/maintenance", "/reminders", "/leads", "/electricity", "/reports", "/tips", "/cashbook", "/export", "/properties", "/announce", "/bills", "/staff", "/billing", "/settings", "/help"]));
  });
});
