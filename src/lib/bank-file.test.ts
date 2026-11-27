import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { compareWithStatement } from "./bank-statement";
import { readStatementFile, statementKind, StatementReadError } from "./bank-file";

const pay = (utr: string, exactPaise: number) => ({ id: 1, utr, exactPaise, creditedRupees: Math.round(exactPaise / 100) });

/** A one-page PDF with the given lines of text. */
function pdf(lines: string[]): Buffer {
  const text = lines.map((l, i) => `BT /F1 10 Tf 40 ${780 - i * 14} Td (${l}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

describe("statement files", () => {
  it("tells the three kinds apart by what is inside", () => {
    expect(statementKind(Buffer.from("%PDF-1.4"))).toBe("pdf");
    expect(statementKind(Buffer.from("PK\x03\x04"))).toBe("excel");
    expect(statementKind(Buffer.from("Date,Credit"))).toBe("csv");
  });

  it("reads an Excel statement, a long UTR written as a number included", async () => {
    const ws = XLSX.utils.aoa_to_sheet([["Account statement"], ["Date", "Narration", "Debit", "Credit", "Balance"], ["08/11/2026", "UPI/CR", "", 6999.77, 100000], ["09/11/2026", "UPI/CR/631289246577/RAVI", "", 7000, 107000]]);
    ws["A5"] = { t: "n", v: 412345678901 };
    ws["D5"] = { t: "n", v: 5000 };
    ws["!ref"] = "A1:E5";
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "S");
    const { kind, statement } = await readStatementFile(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
    expect(kind).toBe("excel");
    expect(statement.creditColumn).toBe(true);
    const r = compareWithStatement([pay("631289246577", 700000), pay("412345678901", 500000), pay("999999999999", 100000)], statement);
    expect(r.map((x) => x.status)).toEqual(["MATCHED", "MATCHED", "MISSING"]);
  });

  it("reads a PDF statement line by line", async () => {
    const { kind, statement } = await readStatementFile(pdf(["Statement", "08/11/2026 UPI/CR/631289246577/RAVI 6999.77 100000.00", "09/11/2026 UPI/CR/500000000002/ASHA 5000.00 105000.00"]));
    expect(kind).toBe("pdf");
    const r = compareWithStatement([pay("631289246577", 699977), pay("500000000002", 450000), pay("111111111111", 100000)], statement);
    expect(r.map((x) => x.status)).toEqual(["MATCHED", "AMOUNT_UNREAD", "MISSING"]);
  });

  // The same three lines as the PDF above, locked with the password "Secret123".
  const LOCKED = Buffer.from("JVBERi0xLjQKJeLjz9MKMSAwIG9iago8PAovUHJvZHVjZXIgPDc5ODc5MTEzZjI+Cj4+CmVuZG9iagoyIDAgb2JqCjw8Ci9UeXBlIC9QYWdlcwovQ291bnQgMQovS2lkcyBbIDQgMCBSIF0KPj4KZW5kb2JqCjMgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDIgMCBSCj4+CmVuZG9iago0IDAgb2JqCjw8Ci9UeXBlIC9QYWdlCi9NZWRpYUJveCBbIDAgMCA2MTIgODQyIF0KL0NvbnRlbnRzIDUgMCBSCi9SZXNvdXJjZXMgPDwKL0ZvbnQgPDwKL0YxIDYgMCBSCj4+Cj4+Ci9QYXJlbnQgMiAwIFIKPj4KZW5kb2JqCjUgMCBvYmoKPDwKL0xlbmd0aCAyMTAKPj4Kc3RyZWFtCp75te0SFlvCM8+garEHzLVDfjIFwQsMyzPZdmuc179ztRVA5pEsoljAv1rUomU40TN8aHFnfz+tIc6PxqMDvLCk7RqGQBHhXiWyCCSzLMtd8Q9rFzh14VCMYeobEaJlim1qIrlRHamc6i0W9590SULHCK4LnoZAG6FkeYl1hRQ5Jf8V+bwEVtw7TDEmrlZ1+huzvrahPjuwUf6NtMtmm9V69TxKNtjUKKVCFKpNWP5NqaKq9GcBusICtMgtZaDj9mGAw+aITDYaXsa61tAQlbvmNgplbmRzdHJlYW0KZW5kb2JqCjYgMCBvYmoKPDwKL1R5cGUgL0ZvbnQKL1N1YnR5cGUgL1R5cGUxCi9CYXNlRm9udCAvSGVsdmV0aWNhCj4+CmVuZG9iago3IDAgb2JqCjw8Ci9WIDIKL1IgMwovTGVuZ3RoIDEyOAovUCA0Mjk0OTY3MjkyCi9GaWx0ZXIgL1N0YW5kYXJkCi9PIDw4ZjM0OTM3OTUxMTc3MWFhZmRmYTIyNjM0YWQxOTFhMzEwMzM2MjU5YWM0N2RhOTI1OTcyMDE4YWM5NjczN2MwPgovVSA8M2JiYTMxZGE1YTIwNGI1MGExMGYzNThiYTI5MmQ1Y2YyOGJmNGU1ZTRlNzU4YTQxNjQwMDRlNTZmZmZhMDEwOD4KPj4KZW5kb2JqCnhyZWYKMCA4CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAxNSAwMDAwMCBuIAowMDAwMDAwMDU5IDAwMDAwIG4gCjAwMDAwMDAxMTggMDAwMDAgbiAKMDAwMDAwMDE2NyAwMDAwMCBuIAowMDAwMDAwMjk1IDAwMDAwIG4gCjAwMDAwMDA1NTYgMDAwMDAgbiAKMDAwMDAwMDYyNiAwMDAwMCBuIAp0cmFpbGVyCjw8Ci9TaXplIDgKL1Jvb3QgMyAwIFIKL0luZm8gMSAwIFIKL0lEIFsgPDM2MzAzOTMzMzczMTM4NjMzNjY0NjE2NDY2NjQ2MTM3MzQzNjMzNjIzODM3NjMzNjYyMzAzNTY2NjQzNzY0NjI+IDwzNjMwMzkzMzM3MzEzODYzMzY2NDYxNjQ2NjY0NjEzNzM0MzYzMzYyMzgzNzYzMzY2MjMwMzU2NjY0Mzc2NDYyPiBdCi9FbmNyeXB0IDcgMCBSCj4+CnN0YXJ0eHJlZgo4NDEKJSVFT0YK", "base64");

  it("asks for the password of a locked PDF, and reads it with the right one", async () => {
    await expect(readStatementFile(LOCKED)).rejects.toMatchObject({ code: "password" });
    await expect(readStatementFile(LOCKED, { password: "wrong" })).rejects.toMatchObject({ code: "wrong-password" });
    const { statement } = await readStatementFile(LOCKED, { password: "Secret123" });
    const r = compareWithStatement([pay("631289246577", 699977), pay("111111111111", 100000)], statement);
    expect(r.map((x) => x.status)).toEqual(["MATCHED", "MISSING"]);
  });

  it("says so when the PDF has no text (a scan)", async () => {
    await expect(readStatementFile(pdf([]))).rejects.toBeInstanceOf(StatementReadError);
    await expect(readStatementFile(pdf([]))).rejects.toMatchObject({ code: "scanned" });
  });

  it("reads a payment written over several lines, the UTR on a later line", async () => {
    const { statement } = await readStatementFile(pdf(["Date Narration Withdrawals Deposits Balance", "08/11/2026 UPI/CR/ 6999.77 100000.00", "631289246577/RAVI/Sunrise", "09/11/2026 UPI/CR/500000000002/ASHA 5000.00 105000.00"]));
    const r = compareWithStatement([pay("631289246577", 699977), pay("500000000002", 500000)], statement);
    expect(r.map((x) => x.status)).toEqual(["MATCHED", "MATCHED"]);
  });

  it("a line that starts with Deposit or Credit does not cut the statement short", async () => {
    const { statement } = await readStatementFile(pdf(["Deposits 12 Withdrawals 3", "Credit summary", "08/11/2026 UPI/CR/631289246577/RAVI 6999.77 100000.00", "09/11/2026 UPI/CR/500000000002/ASHA 5000.00 105000.00"]));
    expect(statement.rows.length).toBeGreaterThanOrEqual(2);
    expect(compareWithStatement([pay("631289246577", 699977)], statement)[0].status).toBe("MATCHED");
  });
});

