import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Colour rules for every screen, checked in the source so a later change cannot quietly break them:
//  1. White text never sits on an amber or yellow background (too little contrast): amber takes dark text.
//  2. Dark text never sits on a dark green background: dark green takes white or light text.
// Each rule looks at one class string at a time (the classes that are applied to one element).
const files: string[] = [];
const walk = (dir: string) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx$/.test(f) && !/\.test\./.test(f)) files.push(p);
  }
};
walk("src");

const strings = (src: string) => [...src.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]).filter((s) => /\b(bg|text)-/.test(s));
const has = (s: string, re: RegExp) => s.split(/\s+/).some((c) => re.test(c));

describe("colour rules", () => {
  it("white text is not put on an amber or yellow background", () => {
    const bad: string[] = [];
    for (const f of files) for (const s of strings(readFileSync(f, "utf8"))) if (has(s, /^bg-(marigold|amber|yellow|orange)-[345]00$/) && has(s, /^text-white$/)) bad.push(`${f}: ${s.slice(0, 90)}`);
    expect(bad).toEqual([]);
  });
  it("dark text is not put on a dark green background", () => {
    const bad: string[] = [];
    for (const f of files) for (const s of strings(readFileSync(f, "utf8"))) if (has(s, /^bg-brand-(600|700|900)$/) && has(s, /^text-(brand-(600|700|900)|ink|muted)$/)) bad.push(`${f}: ${s.slice(0, 90)}`);
    expect(bad).toEqual([]);
  });
});
