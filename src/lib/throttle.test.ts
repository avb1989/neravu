import { vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
import { describe, expect, it } from "vitest";
import { tooManyKey } from "./throttle";

describe("tooManyKey", () => {
  it("lets the allowance through and then says too many, per key", () => {
    const k = `t-${Math.random()}`;
    for (let i = 0; i < 3; i++) expect(tooManyKey(k, 3, 60_000)).toBe(false);
    expect(tooManyKey(k, 3, 60_000)).toBe(true);
    expect(tooManyKey(`other-${k}`, 3, 60_000)).toBe(false);
  });
  it("forgets tries older than the window", () => {
    const k = `w-${Math.random()}`;
    expect(tooManyKey(k, 1, 1)).toBe(false);
    return new Promise<void>((done) => setTimeout(() => { expect(tooManyKey(k, 1, 1)).toBe(false); done(); }, 15));
  });
});
