import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Coverage guard: screen text, placeholders, accessibility labels and alt text must go through t().
// Attribute text written straight into a page is flagged. Allowed: example formats that are not words,
// the brand name, and the founder-only diagnostics / legal / PDF files listed in docs/LOCALISATION.md.
const SKIP_FILES = ["src/components/wa-check.tsx", "src/app/(public)/privacy/page.tsx", "src/lib/pitch-report.tsx", "src/app/(app)/auto-reminders/page.tsx"];
const ALLOWED = [/^QR$/, /^name@bank$/, /^rzp_/, /^neravu$/i, /^https?:/];

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (p.includes("generated")) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith(".tsx") && !p.endsWith(".test.tsx")) out.push(p);
  }
  return out;
}

describe("hard-coded screen text", () => {
  it("has no English written straight into attributes", () => {
    const found: string[] = [];
    for (const f of walk("src")) {
      if (f.replaceAll("\\", "/").startsWith("src/app/admin/")) continue; // founder-only panel, English by design
      if (SKIP_FILES.some((s) => f.replaceAll("\\", "/").endsWith(s))) continue;
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(placeholder|aria-label|alt|title)="([A-Za-z][^"]*)"/g)) {
        if (!ALLOWED.some((r) => r.test(m[2]))) found.push(`${f}: ${m[1]}="${m[2]}"`);
      }
    }
    expect(found).toEqual([]);
  });
});
