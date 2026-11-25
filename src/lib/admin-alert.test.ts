import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const sendText = vi.fn(async (..._a: unknown[]) => ({ ok: true as const }));
const sendTemplate = vi.fn(async (..._a: unknown[]) => ({ ok: true as const }));
const inWindow = vi.fn(async () => false);
vi.mock("./whatsapp", () => ({ sendText, sendTemplate, careTemplates: () => ({ alert: "care_alert" }) }));
vi.mock("./wa-care", () => ({ inWindow }));
vi.mock("./url", () => ({ appOrigin: async () => "https://neravupg.com" }));
vi.mock("./wa-flow-context", () => ({ inFlow: (_: string, fn: () => Promise<unknown>) => fn() }));

const { alertAdminNewSignup, adminAlertPhone } = await import("./admin-alert");

describe("admin sign-up alert", () => {
  beforeEach(() => {
    sendText.mockClear();
    sendTemplate.mockClear();
    delete process.env.ADMIN_ALERT_PHONE;
  });
  it("goes to the admin number, with the name, the phone and the link to Approvals", async () => {
    await alertAdminNewSignup({ name: "Ravi", phone: "9811122233" });
    expect(adminAlertPhone()).toBe("8879615931");
    expect(sendTemplate).toHaveBeenCalledTimes(1);
    const arg = sendTemplate.mock.calls[0][0] as { phone: string; template: string; params: string[] };
    expect(arg.phone).toBe("8879615931");
    expect(arg.template).toBe("care_alert");
    expect(arg.params[1]).toContain("Ravi");
    expect(arg.params[1]).toContain("9811122233");
    expect(arg.params[1]).toContain("https://neravupg.com/admin/approvals");
    expect(sendText).not.toHaveBeenCalled();
  });
  it("is a plain message when the admin number wrote to Neravu in the last day", async () => {
    inWindow.mockResolvedValueOnce(true);
    await alertAdminNewSignup({ name: "Ravi", phone: "9811122233" });
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(sendTemplate).not.toHaveBeenCalled();
  });
  it("can be pointed at another number, and never throws when sending fails", async () => {
    process.env.ADMIN_ALERT_PHONE = "9000000001";
    expect(adminAlertPhone()).toBe("9000000001");
    sendTemplate.mockRejectedValueOnce(new Error("network"));
    await expect(alertAdminNewSignup({ name: "Ravi", phone: "9811122233" })).resolves.toBeUndefined();
  });
});
