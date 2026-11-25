import { describe, expect, it } from "vitest";
import { cleanScope } from "./scope-clean";

const ids = ["a", "b", "c"];
describe("cleanScope", () => {
  it("means all when nothing is saved or the saved text is broken", () => {
    expect(cleanScope(null, ids)).toBeNull();
    expect(cleanScope("", ids)).toBeNull();
    expect(cleanScope("not json", ids)).toBeNull();
    expect(cleanScope('{"a":1}', ids)).toBeNull();
  });
  it("keeps the chosen properties, in the owner's order", () => {
    expect(cleanScope('["c","a"]', ids)).toEqual(["a", "c"]);
    expect(cleanScope('["b"]', ids)).toEqual(["b"]);
  });
  it("drops properties that no longer exist, and treats all of them as all", () => {
    expect(cleanScope('["b","gone"]', ids)).toEqual(["b"]);
    expect(cleanScope('["gone"]', ids)).toBeNull();
    expect(cleanScope('["a","b","c"]', ids)).toBeNull();
  });
});
