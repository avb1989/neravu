import { describe, expect, it } from "vitest";
import { daysSince, shareText, waLink } from "./repairs";

const tpl = (v: { pg: string; place: string; what: string; link: string }) => `Repair at ${v.pg}${v.place}: ${v.what}. ${v.link}`;
const place = (n: string) => `, Room ${n}`;

describe("repairs", () => {
  it("shares what the tenant wrote as it is, with the room, and never the tenant", () => {
    const m = shareText({ pg: "Banyan Nest", room: "101", title: "Geyser not heating", details: "Since Monday", link: "https://x/r/abc", template: tpl, placeTemplate: place });
    expect(m).toBe("Repair at Banyan Nest, Room 101: Geyser not heating. Since Monday. https://x/r/abc");
  });
  it("leaves out the room when there is none, and an empty details line", () => {
    const m = shareText({ pg: "Banyan Nest", room: null, title: "Gate lock broken", details: null, link: "L", template: tpl, placeTemplate: place });
    expect(m).toBe("Repair at Banyan Nest: Gate lock broken. L");
  });
  it("builds a WhatsApp link for a 10 digit number", () => {
    expect(waLink("98450 11122", "hi there")).toBe("https://wa.me/919845011122?text=hi%20there");
  });
  it("counts whole days", () => {
    expect(daysSince(new Date("2026-11-10T10:00:00Z"), new Date("2026-11-13T09:00:00Z"))).toBe(2);
    expect(daysSince(null)).toBe(0);
  });
});
