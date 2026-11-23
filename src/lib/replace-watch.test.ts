import { describe, expect, it } from "vitest";
import { detectItem, replaceWatch, roomFromText, type RepairInput } from "./replace-watch";

const now = new Date("2026-11-20T10:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);
const rep = (title: string, cost: number | null, ago: number, room: string | null = "204", extra: Partial<RepairInput> = {}): RepairInput => ({
  id: Math.random().toString(36).slice(2), propertyId: "p1", room, title, details: null, transcript: null, translatedTranscript: null, cost, createdAt: daysAgo(ago), ...extra,
});

describe("detectItem", () => {
  it("finds the appliance in English, Kannada, Telugu and Hindi", () => {
    expect(detectItem("AC not cooling")).toBe("AC");
    expect(detectItem("ಎಸಿ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ")).toBe("AC");
    expect(detectItem("ఫ్యాన్ శబ్దం చేస్తోంది")).toBe("FAN");
    expect(detectItem("फ्रिज ठंडा नहीं कर रहा")).toBe("FRIDGE");
    expect(detectItem("geyser not heating")).toBe("GEYSER");
    expect(detectItem("water heater leaking")).toBe("GEYSER");
    expect(detectItem("washing machine drum stuck")).toBe("WASHER");
  });
  it("matches whole words only, and ignores things that are not appliances", () => {
    expect(detectItem("Fantastic view complaint")).toBeNull();
    expect(detectItem("tap leaking in bathroom")).toBeNull();
    expect(detectItem("Bracket broken")).toBeNull();
    expect(detectItem("")).toBeNull();
  });
  it("reads the voice note text too", () => {
    expect(detectItem("Problem", null, "the ceiling fan is wobbling")).toBe("FAN");
  });
});

describe("roomFromText", () => {
  it("finds a room named in the words", () => {
    expect(roomFromText("Room 204 AC")).toBe("204");
    expect(roomFromText("rm no. 12 fan")).toBe("12");
    expect(roomFromText("AC problem")).toBeNull();
  });
});

describe("replaceWatch", () => {
  it("stays quiet for one small repair", () => {
    expect(replaceWatch([rep("AC not cooling", 2500, 20)], now)).toEqual([]);
  });
  it("warns before the repairs cost more than a new one", () => {
    const rows = replaceWatch([rep("AC gas refill", 3500, 100), rep("AC not cooling", 4200, 60), rep("AC leaking water", 3800, 10)], now);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ item: "AC", room: "204", repairs: 3, spent: 11500, level: "watch", estimated: false });
    expect(rows[0].pct).toBe(30);
  });
  it("says replace once most of a new one has been paid", () => {
    const rows = replaceWatch([rep("fridge not cooling", 9000, 300), rep("fridge compressor", 6000, 40)], now);
    expect(rows[0]).toMatchObject({ item: "FRIDGE", level: "replace", spent: 15000, pct: 100 });
  });
  it("uses a typical bill when no cost was written, and says so", () => {
    const rows = replaceWatch([rep("fan noise", null, 90), rep("fan not running", null, 50), rep("fan wobble", null, 5)], now);
    expect(rows[0]).toMatchObject({ item: "FAN", repairs: 3, level: "watch", estimated: true });
  });
  it("counts each room separately and ignores repairs older than a year", () => {
    const rows = replaceWatch([rep("fan broken", 600, 10, "101"), rep("fan broken", 600, 20, "102"), rep("fan old", 5000, 400, "101")], now);
    expect(rows).toEqual([]);
  });
  it("lists the costliest first, replace before watch", () => {
    const rows = replaceWatch(
      [rep("geyser leak", 2000, 30, "301"), rep("geyser element", 1500, 10, "301"), rep("fan broken", 1500, 30, "302"), rep("fan broken again", 1600, 10, "302")],
      now,
    );
    expect(rows.map((r) => r.item)).toEqual(["FAN", "GEYSER"]);
    expect(rows[0].level).toBe("replace");
  });
  it("lets the owner's own price count", () => {
    expect(replaceWatch([rep("AC repair", 9000, 10)], now, { AC: 15000 })[0]?.level).toBe("watch");
  });
});
