import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MinDateInput } from "./min-date-input";

describe("MinDateInput", () => {
  it("greys out every day before the earliest and keeps the rest tappable", () => {
    const html = renderToStaticMarkup(createElement(MinDateInput, {name: "d", min: "2026-12-10", defaultValue: "2026-12-10", locale: "en-IN", prevLabel: "Back", nextLabel: "Next"}));
    const off = [...html.matchAll(/<button[^>]*disabled=""[^>]*data-date="(\d{4}-\d\d-\d\d)"/g)].map((m) => m[1]);
    expect(off).toHaveLength(9);
    expect(off[0]).toBe("2026-12-01");
    expect(off.at(-1)).toBe("2026-12-09");
    expect(html).toContain('value="2026-12-10"');
    expect(html).not.toMatch(/data-date="2026-12-10"[^>]*disabled/);
  });
  it("has no limit without a minimum", () => {
    const html = renderToStaticMarkup(createElement(MinDateInput, {name: "d", defaultValue: "2026-12-10", locale: "en-IN", prevLabel: "Back", nextLabel: "Next"}));
    expect(html.match(/data-date="[^"]*"[^>]*disabled/g)).toBeNull();
  });
});
