import { vi, describe, expect, it, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));

const props = [
  { id: "p1", name: "Sunrise PG" },
  { id: "p2", name: "Lakeview Gents" },
  { id: "p3", name: "Meadow Ladies" },
];
let lastProp: string | null = null;
const sent: { to: string; text: string; button: string; rows: { id: string; title: string; description?: string }[] }[] = [];

vi.mock("./db", () => ({
  db: {
    property: {
      findMany: async () => props.slice().sort((a, b) => a.name.localeCompare(b.name)),
      findFirst: async ({ where }: { where: { id: string } }) => props.find((p) => p.id === where.id) ?? null,
    },
    expense: { findFirst: async () => (lastProp ? { propertyId: lastProp } : null) },
  },
}));
vi.mock("./whatsapp", () => ({
  sendList: async (to: string, text: string, button: string, rows: { id: string; title: string; description?: string }[]) => {
    sent.push({ to, text, button, rows });
    return { ok: true };
  },
}));

import { askProperty, propertyAt, propertyChoices } from "./wa-property";

const t = ((k: string) => ({ wpAsk: "Which PG is this for?", wcChoose: "Choose", wpLast: "Last used", wpAllName: "All properties", wpAllDesc: "Shared by every PG" })[k] ?? k) as never;

beforeEach(() => {
  lastProp = null;
  sent.length = 0;
});

describe("which PG question", () => {
  it("lists the PGs by name when nothing was used before", async () => {
    const { list, last } = await propertyChoices("o1", null);
    expect(list.map((p) => p.id)).toEqual(["p2", "p3", "p1", "ALL"]);
    expect(last).toBeNull();
  });

  it("puts the PG used last on top", async () => {
    lastProp = "p1";
    const { list, last } = await propertyChoices("o1", "s1");
    expect(list.map((p) => p.id)).toEqual(["p1", "p2", "p3", "ALL"]);
    expect(last).toBe("p1");
  });

  it("ignores a last-used PG that no longer exists", async () => {
    lastProp = "gone";
    const { list, last } = await propertyChoices("o1", null);
    expect(last).toBeNull();
    expect(list).toHaveLength(4);
  });

  it("sends a list with one row per PG, the ids pointing at the saved order", async () => {
    lastProp = "p3";
    const { list, last } = await propertyChoices("o1", null);
    await askProperty("9199", t, "expp_abc1234567", list, last);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toBe("Which PG is this for?");
    expect(sent[0].rows.map((r) => r.id)).toEqual(["expp_abc1234567_0", "expp_abc1234567_1", "expp_abc1234567_2", "expp_abc1234567_3"]);
    // The last row is "All properties".
    expect(sent[0].rows[3]).toMatchObject({ title: "All properties", description: "Shared by every PG" });
    expect(sent[0].rows[0]).toMatchObject({ title: "Meadow Ladies", description: "Last used" });
    expect(sent[0].rows[1].description).toBeUndefined();
  });

  it("keeps at most 10 rows (WhatsApp's limit), the last one being All properties, and cuts long names to 24 characters", async () => {
    for (let i = 0; i < 12; i++) props.push({ id: `x${i}`, name: `A very long property name number ${i}` });
    const { list } = await propertyChoices("o1", null);
    expect(list).toHaveLength(10);
    expect(list[9].id).toBe("ALL");
    await askProperty("9199", t, "expp_abc1234567", list, null);
    expect(sent[0].rows.every((r) => r.title.length <= 24)).toBe(true);
    expect(sent[0].rows.find((r) => r.title.startsWith("A very long"))?.description).toBeTruthy();
    props.length = 3;
  });

  it("finds the PG for a tapped row, and nothing for a bad row", async () => {
    expect((await propertyAt("o1", ["p2", "p1"], 1, t))?.name).toBe("Sunrise PG");
    expect(await propertyAt("o1", ["p2", "p1"], 5, t)).toBeNull();
    expect(await propertyAt("o1", undefined, 0, t)).toBeNull();
    expect(await propertyAt("o1", ["not-mine"], 0, t)).toBeNull();
  });

  it("finds All properties at its row, with its words", async () => {
    expect(await propertyAt("o1", ["p2", "ALL"], 1, t)).toEqual({ id: "ALL", name: "All properties" });
  });
});
