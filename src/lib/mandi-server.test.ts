import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const row = (state: string, market: string, p: number) => ({ state, district: "d", market, commodity: "Onion", variety: "v", grade: "g", arrival_date: "25/11/2026", min_price: p, max_price: p, modal_price: p });
const answer = (records: unknown[]) => ({ ok: true, json: async () => ({ status: "ok", records }) });

describe("wholesaleFor", () => {
  beforeEach(() => {
    process.env.DATA_GOV_IN_KEY = "test-key";
  });
  afterEach(() => {
    delete process.env.DATA_GOV_IN_KEY;
    vi.unstubAllGlobals();
  });
  it("uses the state's own markets when there are enough", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer([row("Karnataka", "a", 4000), row("Karnataka", "b", 4400), row("Karnataka", "c", 4200)])));
    const { wholesaleFor } = await import("./mandi-server");
    expect(await wholesaleFor("Karnataka", "ONION")).toMatchObject({ perKg: 42, markets: 3, near: false });
  });
  it("falls back to nearby states, and marks it", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("Karnataka") ? answer([]) : answer([row("Tamil Nadu", "m1", 6000), row("Tamil Nadu", "m2", 6200), row("Tamil Nadu", "m3", 5800), row("Tamil Nadu", "m4", 6400)]))));
    const { wholesaleFor } = await import("./mandi-server");
    const w = await wholesaleFor("Karnataka", "ONION");
    expect(w?.near).toBe(true);
    expect(w?.perKg).toBeGreaterThan(55);
  });
  it("gives nothing when the key is missing or the portal fails", async () => {
    const { wholesaleFor, stateRows } = await import("./mandi-server");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    expect(await wholesaleFor("Karnataka", "ONION")).toBeNull();
    delete process.env.DATA_GOV_IN_KEY;
    expect(await stateRows("Karnataka", "ONION")).toBeNull();
  });
  it("sends the key and the filters the portal expects", async () => {
    const f = vi.fn(async () => answer([]));
    vi.stubGlobal("fetch", f);
    const { stateRows } = await import("./mandi-server");
    await stateRows("Tamil Nadu", "TOMATO");
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("api-key=test-key");
    expect(url).toContain("filters[state.keyword]=Tamil%20Nadu");
    expect(url).toContain("filters[commodity]=Tomato");
    expect(url).toContain("format=json");
  });
});
