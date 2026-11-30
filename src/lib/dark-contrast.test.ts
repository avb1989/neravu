import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The dark My PG colours live in globals.css. This reads them from there and checks every text-on-background pair against
// WCAG AA (4.5 to 1 for text), so a later colour change cannot quietly make something hard to read.
const css = readFileSync("src/app/globals.css", "utf8");
const dark = css.slice(css.indexOf(':root[data-mypg-theme="dark"] {'));

const hex = (v: string) => {
  const n = parseInt(v.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lum = (v: string) => {
  const [r, g, b] = hex(v).map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const variable = (name: string) => {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(dark);
  if (!m) throw new Error(`${name} not found in the dark block`);
  return m[1];
};
// The colour a class gets in dark mode: its `color` or `background-color`.
const rule = (selector: string, prop: "color" | "background-color") => {
  const esc = selector.replace(/[.\\/]/g, (c) => `\\${c}`);
  const m = new RegExp(`${esc}[^{]*\\{[^}]*?(?<![-\\w])${prop}:\\s*(#[0-9a-fA-F]{6})`).exec(dark);
  if (!m) throw new Error(`${selector} ${prop} not found`);
  return m[1];
};

const canvas = variable("--color-canvas");
const surface = variable("--mypg-surface");
const ink = variable("--color-ink");
const muted = variable("--color-muted");
const chip = variable("--color-brand-50");
const link = rule(".text-brand-600", "color");
const red = rule(".text-red-700", "color");
const amber = rule(".text-amber-700", "color");
const green = rule(".text-green-600", "color");
const redBg = rule(".bg-red-50", "background-color");
const amberBg = rule(".bg-marigold-100", "background-color");

const pairs: [string, string, string, number][] = [
  ["ink on the page", ink, canvas, 4.5],
  ["ink on a card", ink, surface, 4.5],
  ["muted on the page", muted, canvas, 4.5],
  ["muted on a card", muted, surface, 4.5],
  ["muted on a chip", muted, chip, 4.5],
  ["link on the page", link, canvas, 4.5],
  ["link on a card", link, surface, 4.5],
  ["link on a chip", link, chip, 4.5],
  ["red on a card", red, surface, 4.5],
  ["red on its tint", red, redBg, 4.5],
  ["amber on a card", amber, surface, 4.5],
  ["amber on its tint", amber, amberBg, 4.5],
  ["green on a card", green, surface, 4.5],
  ["dark text on an amber button", "#06201c", "#ffaa33", 4.5],
  ["dark text on an amber button hover", "#06201c", "#f59000", 4.5],
  ["white on the green bar", "#ffffff", "#0f4a40", 4.5],
  ["icon lines on the icon box (same as light)", "#0b3b33", "#eaf3f0", 4.5],
  ["ink on its red tint", ink, redBg, 4.5],
  ["ink on its amber tint", ink, amberBg, 4.5],
];

describe("dark My PG contrast", () => {
  for (const [name, fg, bg, min] of pairs) {
    it(`${name} is at least ${min} to 1`, () => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  }
});
