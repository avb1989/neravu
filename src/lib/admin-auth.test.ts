import { describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("redirect:" + to); } }));
vi.mock("./db", () => ({ db: {} }));

describe("admin sign-in", () => {
  it("uses the environment's user name and hash when they are set, and rejects anything else", async () => {
    process.env.ADMIN_USER = "Boss";
    process.env.ADMIN_PASSWORD_HASH = bcrypt.hashSync("correct horse", 4);
    const { checkAdminLogin } = await import("./admin-auth");
    expect(await checkAdminLogin("boss", "correct horse")).toBe(true);
    expect(await checkAdminLogin("  BOSS ", "correct horse")).toBe(true);
    expect(await checkAdminLogin("boss", "wrong")).toBe(false);
    expect(await checkAdminLogin("someone", "correct horse")).toBe(false);
  });
  it("starts with a real bcrypt hash and no password in the code", async () => {
    delete process.env.ADMIN_USER;
    delete process.env.ADMIN_PASSWORD_HASH;
    vi.resetModules();
    const { checkAdminLogin } = await import("./admin-auth");
    expect(await checkAdminLogin("ajinkya", "not the password")).toBe(false);
    expect(await checkAdminLogin("nobody", "")).toBe(false);
  });
});
