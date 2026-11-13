import { describe, expect, it } from "vitest";
import { CAPS, allowed, grantableBy, joinRoles, parseRoles } from "./permissions";

describe("roles and what they may do", () => {
  it("the owner may do everything", () => {
    for (const c of CAPS) expect(allowed({ owner: true, roles: [] }, c)).toBe(true);
  });
  it("a plain caretaker gets none of the extra capabilities, only the repairs they always ran", () => {
    for (const c of CAPS) expect(allowed({ owner: false, roles: ["CARETAKER"] }, c)).toBe(c === "repairs.manage");
  });
  it("repairs are forwarded and closed by the owner, a manager or a caretaker, not by an accountant or co-owner", () => {
    expect(allowed({ owner: true, roles: [] }, "repairs.manage")).toBe(true);
    expect(allowed({ owner: false, roles: ["MANAGER"] }, "repairs.manage")).toBe(true);
    expect(allowed({ owner: false, roles: ["CARETAKER"] }, "repairs.manage")).toBe(true);
    expect(allowed({ owner: false, roles: ["ACCOUNTANT"] }, "repairs.manage")).toBe(false);
    expect(allowed({ owner: false, roles: ["CO_OWNER"] }, "repairs.manage")).toBe(false);
    expect(allowed({ owner: false, roles: ["ACCOUNTANT", "CARETAKER"] }, "repairs.manage")).toBe(true);
  });
  it("the manager runs tenants, rooms, staff and messages but not the money", () => {
    const m = { owner: false, roles: ["MANAGER" as const] };
    expect(allowed(m, "tenants.manage")).toBe(true);
    expect(allowed(m, "staff.manage")).toBe(true);
    expect(allowed(m, "finance.view")).toBe(true);
    expect(allowed(m, "finance.edit")).toBe(false);
  });
  it("the accountant gets the money and the reports, not tenants or staff", () => {
    const a = { owner: false, roles: ["ACCOUNTANT" as const] };
    expect(allowed(a, "finance.edit")).toBe(true);
    expect(allowed(a, "reports.view")).toBe(true);
    expect(allowed(a, "tenants.manage")).toBe(false);
    expect(allowed(a, "staff.manage")).toBe(false);
  });
  it("one person can hold several roles and gets all of them", () => {
    const both = { owner: false, roles: ["MANAGER" as const, "ACCOUNTANT" as const] };
    expect(allowed(both, "finance.edit")).toBe(true);
    expect(allowed(both, "staff.manage")).toBe(true);
  });
  it("reads and writes the stored form", () => {
    expect(parseRoles("MANAGER, accountant")).toEqual(["MANAGER", "ACCOUNTANT"]);
    expect(parseRoles("nonsense")).toEqual(["CARETAKER"]);
    expect(parseRoles(null)).toEqual(["CARETAKER"]);
    expect(joinRoles([])).toBe("CARETAKER");
    expect(joinRoles(["MANAGER", "MANAGER"])).toBe("MANAGER");
  });
  it("only the owner hands out more than the caretaker role", () => {
    expect(grantableBy(false)).toEqual(["CARETAKER"]);
    expect(grantableBy(true)).toContain("CO_OWNER");
  });
});
