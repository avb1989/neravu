import { vi, describe, expect, it } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./db", () => ({ db: {} }));
vi.mock("./url", () => ({ appOrigin: async () => "https://neravupg.com" }));
vi.mock("./paylink", () => ({ payTokens: async () => new Map() }));
import { flowTitle, pushConfigured } from "./notify";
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
  it("alerts are off until the keys are set", () => {
    const before = { a: process.env.VAPID_PUBLIC_KEY, b: process.env.VAPID_PRIVATE_KEY };
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    expect(pushConfigured()).toBe(false);
    process.env.VAPID_PUBLIC_KEY = "x";
    process.env.VAPID_PRIVATE_KEY = "y";
    expect(pushConfigured()).toBe(true);
    if (before.a) process.env.VAPID_PUBLIC_KEY = before.a; else delete process.env.VAPID_PUBLIC_KEY;
    if (before.b) process.env.VAPID_PRIVATE_KEY = before.b; else delete process.env.VAPID_PRIVATE_KEY;
  });
});
