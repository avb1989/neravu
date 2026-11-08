import { vi } from "vitest";
vi.mock("server-only", () => ({}));
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { compareWithStatement } from "./bank-statement";
import { readStatementFile, statementKind } from "./bank-file";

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
});
