import { describe, expect, it } from "vitest";
import { roomFits, roomGender } from "./room-status";

describe("room gender", () => {
  it("a room set to Boys fits boys only", () => {
    const r = { gender: "MALE", occupantGenders: [] };
    expect(roomFits(r, "MALE")).toBe(true);
    expect(roomFits(r, "FEMALE")).toBe(false);
  });
  it("an open empty room fits anyone", () => {
    const r = { gender: null, occupantGenders: [] };
    expect(roomFits(r, "MALE")).toBe(true);
    expect(roomFits(r, "FEMALE")).toBe(true);
  });
  it("an open room takes the gender of the people in it", () => {
    const r = { gender: null, occupantGenders: ["FEMALE", "FEMALE"] };
    expect(roomGender(r)).toBe("FEMALE");
    expect(roomFits(r, "MALE")).toBe(false);
    expect(roomFits(r, "FEMALE")).toBe(true);
  });
  it("old records with no gender do not lock a room", () => {
    const r = { gender: null, occupantGenders: [null, "OTHER"] };
    expect(roomGender(r)).toBe(null);
    expect(roomFits(r, "MALE")).toBe(true);
  });
  it("with no gender chosen yet every room fits", () => {
    expect(roomFits({ gender: "FEMALE", occupantGenders: [] }, null)).toBe(true);
  });
});
