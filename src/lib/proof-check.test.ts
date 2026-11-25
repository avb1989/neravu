import { describe, expect, it } from "vitest";
import { checkProofFields, judge, samePayee, scanMetadata, type JudgeInput, type PaymentRead } from "./proof-check";

const read = (o: Partial<PaymentRead> = {}): PaymentRead => ({ isPayment: true, status: "success", amount: 7000.09, utr: "412345678901", date: "2026-11-08", payeeUpi: "pg@okbank", payeeName: "Sunrise PG", payerName: "Ravi", app: "PhonePe", signs: [], likelihood: 5, ...o });
const input = (o: Partial<JudgeInput> = {}): JudgeInput => ({ meta: scanMetadata(Buffer.from("plain png"), 1080, 2340), read: read(), ownerUpi: "pg@okbank", today: new Date("2026-11-08T00:00:00Z"), duplicateImage: false, duplicateUtr: false, bankSeen: false, codeOk: true, ...o });

describe("payment screenshot checks", () => {
  it("finds the marks AI tools and editors leave", () => {
    expect(scanMetadata(Buffer.from("....<x:DigitalSourceType>trainedAlgorithmicMedia</x:DigitalSourceType>...")).aiMarked).toBe(true);
    expect(scanMetadata(Buffer.from("jumb c2pa.claim")).aiMarked).toBe(true);
    expect(scanMetadata(Buffer.from("tEXtparameters\0prompt, Steps: 30, Sampler: Euler")).aiMarked).toBe(true);
    expect(scanMetadata(Buffer.from("Software Adobe Photoshop 25")).editedBy?.toLowerCase()).toBe("adobe");
    expect(scanMetadata(Buffer.from("plain")).aiMarked).toBe(false);
  });
  it("a phone-shaped picture is fine, a square one is odd", () => {
    expect(scanMetadata(Buffer.from("x"), 1080, 2400).flags).toEqual([]);
    expect(scanMetadata(Buffer.from("x"), 1000, 1000).flags).toContain("ODD_SHAPE");
  });
  it("everything agrees: pass", () => {
    expect(judge(input())).toMatchObject({ verdict: "PASS", score: 0 });
  });
  it("hard facts reject", () => {
    expect(judge(input({ meta: scanMetadata(Buffer.from("trainedAlgorithmicMedia")) })).verdict).toBe("REJECT");
    expect(judge(input({ duplicateImage: true })).reasons).toContain("SAME_IMAGE");
    expect(judge(input({ duplicateUtr: true })).verdict).toBe("REJECT");
    expect(judge(input({ read: read({ likelihood: 90 }) })).verdict).toBe("REVIEW");
    expect(judge(input({ read: read({ isPayment: false }) })).verdict).toBe("REJECT");
    expect(judge(input({ read: read({ status: "failed" }) })).verdict).toBe("REJECT");
  });
  it("doubts go to a person, with reasons", () => {
    const j = judge(input({ read: read({ payeeUpi: "someone@else" }) }));
    expect(j.verdict).toBe("REVIEW");
    expect(j.reasons).toContain("WRONG_PAYEE");
    expect(judge(input({ codeOk: false })).verdict).toBe("REVIEW");
    expect(judge(input({ read: read({ date: "2026-10-20" }) })).reasons).toContain("OLD_OR_FUTURE");
    expect(judge(input({ read: read({ utr: null }) })).reasons).toContain("NO_UTR");
    expect(judge(input({ read: read({ signs: ["uneven font around the amount"], likelihood: 30 }) })).verdict).toBe("REVIEW");
    expect(judge(input({ meta: scanMetadata(Buffer.from("Canva"), 1080, 2400) })).reasons).toContain("EDITOR_METADATA");
  });
  it("a bank alert for the same transaction settles a small doubt but never a hard fact", () => {
    expect(judge(input({ read: read({ payeeUpi: "x@y" }), bankSeen: true })).verdict).toBe("PASS");
    expect(judge(input({ duplicateUtr: true, bankSeen: true })).verdict).toBe("REJECT");
    expect(judge(input({ meta: scanMetadata(Buffer.from("trainedAlgorithmicMedia")), bankSeen: true })).verdict).toBe("REJECT");
  });
});

describe("samePayee", () => {
  it("matches a masked id by its visible end, whatever the handle", () => {
    expect(samePayee("ajinkya5931@oksbi", "••••••5931@upi")).toBe(true);
    expect(samePayee("9845011122@ybl", "••••1122@ybl")).toBe(true);
    expect(samePayee("pg@okbank", "pg@okbank")).toBe(true);
  });
  it("does not match a different id", () => {
    expect(samePayee("pg@okbank", "other@okbank")).toBe(false);
    expect(samePayee("ajinkya5931@oksbi", "••••••1234@upi")).toBe(false);
  });
});

describe("tamper signs", () => {
  it("a sign alone on a picture the model thinks is genuine does not hold the payment", () => {
    expect(judge(input({ read: read({ signs: ["font looks different"], likelihood: 10 }) })).verdict).toBe("PASS");
  });
  it("signs together with doubt do", () => {
    expect(judge(input({ read: read({ signs: ["font looks different"], likelihood: 30 }) })).verdict).toBe("REVIEW");
  });
});

describe("tenant's screenshot field checks", () => {
  const ok = { amount: 7000, utr: "412345678901", payeeUpi: "pg@okbank" };
  it("all good: no problems", () => {
    expect(checkProofFields(ok, "pg@okbank", 700000)).toEqual([]);
  });
  it("reports payee, UTR and amount together when all three are wrong", () => {
    const p = checkProofFields({ amount: 7500, utr: null, payeeUpi: "friend@okaxis" }, "pg@okbank", 700000);
    expect(p.map((x) => x.code)).toEqual(["WRONG_PAYEE", "NO_UTR", "WRONG_AMOUNT"]);
  });
  it("accepts a part payment, never more than what is left, and at least a rupee", () => {
    expect(checkProofFields({ ...ok, amount: 3000 }, "pg@okbank", 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, amount: 1 }, "pg@okbank", 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, amount: 7000.5 }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["WRONG_AMOUNT"]);
    expect(checkProofFields({ ...ok, amount: 0.5 }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["NO_AMOUNT"]);
  });
  it("checks each one on its own", () => {
    expect(checkProofFields({ ...ok, utr: "12" }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["NO_UTR"]);
    expect(checkProofFields({ ...ok, amount: null }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["NO_AMOUNT"]);
    expect(checkProofFields({ ...ok, payeeUpi: "x@y" }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["WRONG_PAYEE"]);
  });
  it("keeps the old rules: masked or missing payee, no owner UPI, paise rounding", () => {
    expect(checkProofFields({ ...ok, payeeUpi: "••••okbank" }, "pg@okbank", 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, payeeUpi: null }, "pg@okbank", 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, payeeUpi: "x@y" }, null, 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, amount: 7000.001 }, "pg@okbank", 700000)).toEqual([]);
    expect(checkProofFields({ ...ok, amount: 7000.09 }, "pg@okbank", 700000).map((x) => x.code)).toEqual(["WRONG_AMOUNT"]);
  });
});
