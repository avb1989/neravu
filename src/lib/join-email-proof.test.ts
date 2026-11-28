import { describe, expect, it } from "vitest";
import { JOIN_PROOF_TTL_MS, joinEmailProven, signJoinEmail } from "./join-email-proof";

describe("join email proof", () => {
  it("accepts the proof for the same PG and email (case and spaces do not matter)", () => {
    const p = signJoinEmail("pg1", "Ravi@Example.com");
    expect(joinEmailProven(p, "pg1", " ravi@example.com ")).toBe(true);
  });
  it("refuses another email, another PG, a made-up proof, a changed proof and an empty one", () => {
    const p = signJoinEmail("pg1", "ravi@example.com");
    expect(joinEmailProven(p, "pg1", "other@example.com")).toBe(false);
    expect(joinEmailProven(p, "pg2", "ravi@example.com")).toBe(false);
    expect(joinEmailProven("abc.def", "pg1", "ravi@example.com")).toBe(false);
    expect(joinEmailProven(p.slice(0, -2) + "xx", "pg1", "ravi@example.com")).toBe(false);
    expect(joinEmailProven("", "pg1", "ravi@example.com")).toBe(false);
    expect(joinEmailProven(null, "pg1", "ravi@example.com")).toBe(false);
  });
  it("stops working after 30 minutes", () => {
    const now = Date.now();
    const p = signJoinEmail("pg1", "ravi@example.com", now);
    expect(joinEmailProven(p, "pg1", "ravi@example.com", now + JOIN_PROOF_TTL_MS - 1000)).toBe(true);
    expect(joinEmailProven(p, "pg1", "ravi@example.com", now + JOIN_PROOF_TTL_MS + 1000)).toBe(false);
  });
});
