import { describe, expect, it } from "vitest";
import { FIRST_WEEK_MS, firstWeekVisible } from "./first-week";

describe("first-week guide", () => {
  const now = 1_000_000_000_000;
  it("shows on the first visit", () => expect(firstWeekVisible(null, now, false)).toBe(true));
  it("shows during the first 7 days", () => expect(firstWeekVisible(now - 3 * 24 * 3600 * 1000, now, false)).toBe(true));
  it("hides after 7 days", () => expect(firstWeekVisible(now - FIRST_WEEK_MS - 1, now, false)).toBe(false));
  it("hides once closed", () => expect(firstWeekVisible(null, now, true)).toBe(false));
});
