import { vi, describe, expect, it, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./url", () => ({ appOrigin: async () => "https://neravupg.com" }));
vi.mock("./paylink", () => ({ payTokens: async () => new Map([["t1", "tok"]]) }));
const sent: { to: string; subject: string; text: string; html?: string; attachments?: { filename: string; content: Buffer }[] }[] = [];
let enabled = true;
vi.mock("./email", () => ({ emailEnabled: () => enabled, sendEmail: async (m: { to: string; subject: string; text: string; html?: string; attachments?: { filename: string; content: Buffer }[] }) => (sent.push(m), true) }));
const notes: { emailOk?: boolean }[] = [];
let tenantEmail: string | null = "t@example.com";
vi.mock("./db", () => ({
  db: {
    appKey: { findMany: async () => [], createMany: async () => undefined },
    tenant: { findFirst: async () => ({ language: "en", email: tenantEmail, owner: { language: "en", name: "Owner", businessName: "Sunrise PG" } }) },
    notification: { create: async () => ({ id: "n1" }), update: async ({ data }: { data: { emailOk?: boolean } }) => (notes.push(data), {}) },
    pushSubscription: { findMany: async () => [] },
    owner: { findUnique: async () => ({ language: "en", email: "owner@example.com" }) },
    staff: { findMany: async () => [] },
  },
}));
import { notifyTenant, notifyTeam } from "./notify";

beforeEach(() => {
  sent.length = 0;
  notes.length = 0;
  enabled = true;
  tenantEmail = "t@example.com";
});

describe("email alongside alerts", () => {
  it("emails the tenant the same words, with the My PG link and the PG name", async () => {
    await notifyTenant({ ownerId: "o1", tenantId: "t1", flow: "rent-reminder", body: "Rent of 8,000 is due. Pay in My PG.", emailLead: "Rent of 8,000 is due.", facts: [["Amount", "₹8,000"], ["Pay to (UPI ID)", "sunrise@upi"]] });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("t@example.com");
    expect(sent[0].subject).toContain("Sunrise PG");
    expect(sent[0].text).toContain("Rent of 8,000 is due.");
    expect(sent[0].text).not.toContain("Pay in My PG"); // the email says it all; My PG is only a button
    expect(sent[0].text).toContain("Pay to (UPI ID): sunrise@upi");
    expect(sent[0].html).toContain("sunrise@upi");
    expect(sent[0].text).toContain("https://neravupg.com/pay/tok");
    expect(notes[0]?.emailOk).toBe(true);
  });
  it("passes an attachment (the receipt PDF) on to the email", async () => {
    await notifyTenant({ ownerId: "o1", tenantId: "t1", flow: "receipt", body: "Receipt", attachments: [{ filename: "R-1.pdf", content: Buffer.from("%PDF") }] });
    expect(sent[0].attachments?.[0].filename).toBe("R-1.pdf");
  });
  it("sends nothing when the tenant has no email, or email is off", async () => {
    tenantEmail = null;
    await notifyTenant({ ownerId: "o1", tenantId: "t1", flow: "receipt", body: "x" });
    tenantEmail = "t@example.com";
    enabled = false;
    await notifyTenant({ ownerId: "o1", tenantId: "t1", flow: "receipt", body: "x" });
    expect(sent).toHaveLength(0);
  });
  it("emails the owner about a team alert, once per kind in a quarter of an hour", async () => {
    const text = () => "A tenant has a problem";
    await notifyTeam({ ownerId: "o-mail", flow: "staff-alerts", text, path: "/repairs" });
    await notifyTeam({ ownerId: "o-mail", flow: "staff-alerts", text, path: "/repairs" });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("owner@example.com");
    expect(sent[0].text).toContain("https://neravupg.com/repairs");
  });
});
