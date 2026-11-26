import { vi, describe, expect, it, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
type Row = { id: string; purpose: string; email: string; subject: string; codeHash: string; payload: unknown; tries: number; expiresAt: Date; usedAt: Date | null; createdAt: Date };
const rows: Row[] = [];
let n = 0;
const sentMail: { to: string; subject: string; text: string }[] = [];
let sendOk = true;
vi.mock("./email", () => ({ sendEmail: async (m: { to: string; subject: string; text: string }) => (sendOk ? (sentMail.push(m), true) : false) }));
vi.mock("./db", () => ({
  db: {
    emailOtp: {
      updateMany: async ({ where, data }: { where: Partial<Row>; data: Partial<Row> }) => {
        let c = 0;
        for (const r of rows) if ((where.id === undefined || r.id === where.id) && (where.purpose === undefined || r.purpose === where.purpose) && (where.subject === undefined || r.subject === where.subject) && (where.usedAt === undefined || r.usedAt === where.usedAt)) (Object.assign(r, data), c++);
        return { count: c };
      },
      create: async ({ data }: { data: Partial<Row> }) => {
        const r = { id: `o${++n}`, tries: 0, usedAt: null, createdAt: new Date(Date.now() + n), payload: null, codeHash: "", ...data } as Row;
        rows.push(r);
        return { id: r.id };
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const r = rows.find((x) => x.id === where.id)!;
        for (const [k, v] of Object.entries(data)) (r as Record<string, unknown>)[k] = typeof v === "object" && v && "increment" in v ? (r as unknown as Record<string, number>)[k] + (v as { increment: number }).increment : v;
        return r;
      },
      findUnique: async ({ where }: { where: { id: string } }) => (() => { const r = rows.find((x) => x.id === where.id); return r ? { ...r } : null; })(),
      findFirst: async ({ where }: { where: Partial<Row> }) => rows.filter((r) => r.purpose === where.purpose && r.subject === where.subject && !r.usedAt).sort((a, b) => +b.createdAt - +a.createdAt)[0] ?? null,
    },
  },
}));
import { checkOtp, cleanCode, maskEmail, startOtp } from "./email-otp";

const codeOf = () => /(\d{6})/.exec(sentMail[sentMail.length - 1].subject)![1];
beforeEach(() => {
  rows.length = 0;
  sentMail.length = 0;
  sendOk = true;
});

describe("email codes", () => {
  it("emails a 6-digit code and accepts it once", async () => {
    const id = (await startOtp({ purpose: "SIGNUP", email: "A@Ex.com", subject: "a@ex.com", payload: { name: "Asha" }, lang: "en" }))!;
    expect(sentMail[0].to).toBe("a@ex.com");
    const code = codeOf();
    expect(code).toMatch(/^\d{6}$/);
    expect(rows[0].codeHash).not.toContain(code); // only a hash is kept
    const r = await checkOtp({ id }, code);
    expect(r).toMatchObject({ ok: true, email: "a@ex.com", payload: { name: "Asha" } });
    expect((await checkOtp({ id }, code)).ok).toBe(false); // used up
  });
  it("a wrong code fails, and five wrong tries lock it even for the right code", async () => {
    const id = (await startOtp({ purpose: "SIGNUP", email: "a@ex.com", subject: "a@ex.com", lang: "en" }))!;
    const right = codeOf();
    const wrong = right === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect(await checkOtp({ id }, wrong)).toEqual({ ok: false, reason: "bad" });
    expect(await checkOtp({ id }, wrong)).toEqual({ ok: false, reason: "locked" });
    expect(await checkOtp({ id }, right)).toEqual({ ok: false, reason: "locked" });
  });
  it("an old code stops working when a new one is asked for, and nobody else's code is touched", async () => {
    const a1 = (await startOtp({ purpose: "SIGNUP", email: "a@ex.com", subject: "a@ex.com", lang: "en" }))!;
    const oldCode = codeOf();
    const b = (await startOtp({ purpose: "SIGNUP", email: "b@ex.com", subject: "b@ex.com", lang: "en" }))!;
    const bCode = codeOf();
    await startOtp({ purpose: "SIGNUP", email: "a@ex.com", subject: "a@ex.com", lang: "en" });
    expect((await checkOtp({ id: a1 }, oldCode)).ok).toBe(false);
    expect((await checkOtp({ id: b }, bCode)).ok).toBe(true);
  });
  it("an expired code fails", async () => {
    const id = (await startOtp({ purpose: "SIGNUP", email: "a@ex.com", subject: "a@ex.com", lang: "en" }))!;
    const code = codeOf();
    rows[0].expiresAt = new Date(Date.now() - 1000);
    expect(await checkOtp({ id }, code)).toEqual({ ok: false, reason: "expired" });
  });
  it("is found by purpose and subject (the latest one), and returns null if the email could not be sent", async () => {
    await startOtp({ purpose: "OWNER_EMAIL", email: "o@ex.com", subject: "owner1", lang: "en" });
    expect((await checkOtp({ purpose: "OWNER_EMAIL", subject: "owner1" }, codeOf())).ok).toBe(true);
    sendOk = false;
    expect(await startOtp({ purpose: "OWNER_EMAIL", email: "o@ex.com", subject: "owner2", lang: "en" })).toBeNull();
  });
  it("cleans typed codes and hides most of an address", () => {
    expect(cleanCode(" 12 34-56 ")).toBe("123456");
    expect(maskEmail("asha@gmail.com")).toBe("a***@gmail.com");
  });
});
