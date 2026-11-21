import { describe, expect, it } from "vitest";
import { readFromOcrText } from "./pay-ocr";

describe("readFromOcrText", () => {
  it("reads a Google Pay confirmation", () => {
    const r = readFromOcrText(`Google Pay\nPaid to Banyan Nest PG\n₹7,000\nCompleted\nUPI transaction ID\n402188301127\nTo: banyannest@okhdfcbank\nFrom: Arjun (arjun@okicici)`);
    expect(r.read.amount).toBe(7000);
    expect(r.read.utr).toBe("402188301127");
    expect(r.read.status).toBe("success");
    expect(r.read.app).toBe("GPay");
    expect(r.read.payeeUpis).toContain("banyannest@okhdfcbank");
    expect(r.confident).toBe(true);
  });
  it("reads a UTR the OCR split into groups, and paise", () => {
    const r = readFromOcrText(`PhonePe\nPayment successful\n₹6,999.77\nUTR: 4021 8830 1127\nPaid to 9876543210@ybl`);
    expect(r.read.amount).toBe(6999.77);
    expect(r.read.utr).toBe("402188301127");
    expect(r.confident).toBe(true);
  });
  it("takes the first amount, not a later fee or balance", () => {
    const r = readFromOcrText(`Paytm\n₹ 3,500\nTransaction successful\nUPI Ref No: 402188301127\nBalance ₹ 12,000`);
    expect(r.read.amount).toBe(3500);
  });
  it("is not confident about a failed or pending payment", () => {
    expect(readFromOcrText(`₹1,000\nPayment failed\nUTR 402188301127`).confident).toBe(false);
    expect(readFromOcrText(`₹1,000\nPayment pending\nUTR 402188301127`).confident).toBe(false);
  });
  it("is not confident when the UTR or the amount is missing", () => {
    expect(readFromOcrText(`₹1,000\nCompleted`).confident).toBe(false);
    expect(readFromOcrText(`Completed\nUTR 402188301127`).confident).toBe(false);
  });
  it("does not mistake a 10-digit phone number or a longer number for a UTR", () => {
    expect(readFromOcrText(`₹1,000\nCompleted\n9876543210\nAcc 1234567890123456`).read.utr).toBeNull();
  });
});
