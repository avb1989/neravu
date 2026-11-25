import { describe, expect, it } from "vitest";
import { bedLayout } from "./bed-layout";

describe("where the beds of a room are drawn", () => {
  it("puts A on the left and B on the right nearest the door, then C and D in the next row", () => {
    expect(bedLayout(["A", "B", "C", "D"])).toEqual([
      { label: "A", row: 0, col: 0 },
      { label: "B", row: 0, col: 1 },
      { label: "C", row: 1, col: 0 },
      { label: "D", row: 1, col: 1 },
    ]);
  });
  it("works for one bed, three beds, and beds given in any order", () => {
    expect(bedLayout(["A"])).toEqual([{ label: "A", row: 0, col: 0 }]);
    expect(bedLayout(["C", "A", "B"]).map((b) => `${b.label}${b.row}${b.col}`)).toEqual(["A00", "B01", "C10"]);
  });
});
