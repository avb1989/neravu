import { vi, describe, expect, it } from "vitest";
vi.mock("server-only", () => ({}));
const rows: { name: string; value: string }[] = [];
vi.mock("./db", () => ({
  db: {
    appKey: {
      findMany: async () => rows.slice(),
      createMany: async ({ data }: { data: { name: string; value: string }[] }) => {
        for (const d of data) if (!rows.some((r) => r.name === d.name)) rows.push(d);
      },
    },
  },
}));
vi.mock("./url", () => ({ appOrigin: async () => "https://neravupg.com" }));
vi.mock("./paylink", () => ({ payTokens: async () => new Map() }));
import { flowTitle } from "./notify";
import { LANGS } from "./i18n";
import { WA_FLOWS } from "./wa-flows";

const TENANT_FLOWS = ["welcome", "rent-reminder", "receipt", "not-found", "not-received", "refund-paid", "moveout-reminder", "agreement-changed", "repair-updates", "announcement", "staff-alerts"];

describe("notification titles", () => {
  it("every tenant message (and the team alert) has a title in every language", () => {
    for (const flow of TENANT_FLOWS) {
      const titles = LANGS.map((l) => flowTitle(flow, l.code));
      expect(titles.every((x) => x && !/^nt[A-Z]/.test(x)), flow).toBe(true);
      expect(new Set(titles).size, flow + " is translated").toBeGreaterThan(1);
    }
  });
  it("only messages that exist in the WhatsApp list are used", () => {
    const ids = new Set(WA_FLOWS.map((f) => f.id));
    for (const flow of TENANT_FLOWS) expect(ids.has(flow), flow).toBe(true);
  });
  it("makes its own keys once, keeps them, and web-push accepts them", async () => {
    const before = { a: process.env.VAPID_PUBLIC_KEY, b: process.env.VAPID_PRIVATE_KEY };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    vi.resetModules();
    const m1 = await import("./notify");
    expect(await m1.pushConfigured()).toBe(true);
    const pub = await m1.vapidPublicKey();
    expect(pub).toHaveLength(87); // 65 bytes, URL-safe base64
    expect(rows.map((r) => r.name).sort()).toEqual(["vapid-private", "vapid-public"]);
    vi.resetModules(); // another server starts: it reads the saved pair instead of making a new one
    const m2 = await import("./notify");
    expect(await m2.vapidPublicKey()).toBe(pub);
    expect(rows).toHaveLength(2);
    const webpush = await import("web-push");
    expect(() => webpush.setVapidDetails("mailto:a@b.co", pub, rows.find((r) => r.name === "vapid-private")!.value)).not.toThrow();
    if (before.a) process.env.VAPID_PUBLIC_KEY = before.a;
    if (before.b) process.env.VAPID_PRIVATE_KEY = before.b;
  });
  it("keys set in the environment are used as they are", async () => {
    const before = { a: process.env.VAPID_PUBLIC_KEY, b: process.env.VAPID_PRIVATE_KEY };
    process.env.VAPID_PUBLIC_KEY = "x";
    process.env.VAPID_PRIVATE_KEY = "y";
    vi.resetModules();
    const m = await import("./notify");
    expect(await m.pushConfigured()).toBe(true);
    expect(await m.vapidPublicKey()).toBe("x");
    if (before.a) process.env.VAPID_PUBLIC_KEY = before.a; else delete process.env.VAPID_PUBLIC_KEY;
    if (before.b) process.env.VAPID_PRIVATE_KEY = before.b; else delete process.env.VAPID_PRIVATE_KEY;
  });
});
