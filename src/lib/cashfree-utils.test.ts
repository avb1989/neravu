import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { makeLinkId, parsePaidLink, tenantFromLinkId, verifySignature } from "./cashfree-utils";

const sign = (ts: string, raw: string, secret: string) => createHmac("sha256", secret).update(ts + raw).digest("base64");

describe("cashfree", () => {
  it("checks the webhook signature (timestamp + body, base64)", () => {
    const raw = '{"type":"PAYMENT_LINK_EVENT"}';
    expect(verifySignature(raw, "1700000000", sign("1700000000", raw, "secret-key-1"), "secret-key-1")).toBe(true);
    expect(verifySignature(raw, "1700000000", sign("1700000000", raw, "other"), "secret-key-1")).toBe(false);
    expect(verifySignature(raw + " ", "1700000000", sign("1700000000", raw, "secret-key-1"), "secret-key-1")).toBe(false);
    expect(verifySignature(raw, null, "x", "secret-key-1")).toBe(false);
  });

  it("puts the tenant in the link id and reads it back", () => {
    const id = makeLinkId("cmabc123DEF456ghi789jkl0m", 1700000000000);
    expect(id.length).toBeLessThanOrEqual(50);
    expect(tenantFromLinkId(id)).toBe("cmabc123DEF456ghi789jkl0m");
    expect(tenantFromLinkId("someone_elses_link")).toBeNull();
  });

  it("reads a paid payment link and nothing else", () => {
    const id = makeLinkId("tenant1", 1);
    expect(parsePaidLink({ type: "PAYMENT_LINK_EVENT", data: { link_id: id, link_status: "PAID", link_amount: 8000, link_amount_paid: 8000 } })).toMatchObject({ tenantId: "tenant1", amountRupees: 8000, amountPaise: 800000 });
    expect(parsePaidLink({ type: "PAYMENT_LINK_EVENT", data: { link_id: id, link_status: "PARTIALLY_PAID", link_amount_paid: 10 } })).toBeNull();
    expect(parsePaidLink({ type: "PAYMENT_SUCCESS_WEBHOOK", data: {} })).toBeNull();
    expect(parsePaidLink({ type: "PAYMENT_LINK_EVENT", data: { link_id: "nope", link_status: "PAID", link_amount_paid: 5 } })).toBeNull();
    expect(parsePaidLink({ type: "PAYMENT_LINK_EVENT", data: { link_id: id, link_status: "PAID", link_amount_paid: -5 } })).toBeNull();
  });
});
