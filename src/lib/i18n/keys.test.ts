import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// All the texts are spread into one object from many files. A key that appears in two files is silently replaced by the later one, so one screen's
// wording can change another's. This fails when the same key is written in two places.
const dir = join(process.cwd(), "src/lib/i18n/parts");

describe("language keys", () => {
  it("no key is defined in more than one place", () => {
    const where = new Map<string, string[]>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts") && n !== "types.ts")) {
      const src = readFileSync(join(dir, f), "utf8");
      for (const m of src.matchAll(/^ {2}"?([\w ]+?)"?: \{/gm)) where.set(m[1], [...(where.get(m[1]) ?? []), f]);
    }
    const dups = [...where.entries()].filter(([, files]) => files.length > 1).map(([k, files]) => `${k}: ${files.join(", ")}`);
    expect(dups).toEqual([]);
  });
});
