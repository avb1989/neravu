import "server-only";
import * as XLSX from "xlsx";
import { getDocumentProxy } from "unpdf";
import { parseCsv, statementFromLines, statementFromRows, type Statement } from "./bank-statement";

/** Bank statements come as CSV, Excel (xlsx or the older xls) or PDF. Look at the file itself, not its name. */
export type StatementKind = "pdf" | "excel" | "csv";

export function statementKind(head: Buffer): StatementKind {
  if (head.subarray(0, 4).toString("latin1") === "%PDF") return "pdf";
  if (head.subarray(0, 2).toString("latin1") === "PK" || head.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) return "excel";
  return "csv";
}

/** Text of a PDF, line by line (the pieces of text that sit at the same height are one line). */
async function pdfLines(buf: Buffer): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const out: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 200); n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const lines = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3);
      const row = lines.get(y) ?? [];
      row.push({ x: it.transform[4], s: it.str });
      lines.set(y, row);
    }
    for (const y of [...lines.keys()].sort((a, b) => b - a)) out.push(lines.get(y)!.sort((a, b) => a.x - b.x).map((c) => c.s).join(" "));
  }
  return out;
}

/** Every sheet of an Excel file as rows of text. Numbers are written in full, so a 12-digit UTR is not shortened to 6.3E+11. */
function excelRows(buf: Buffer): string[][] {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  const rows: string[][] = [];
  for (const name of wb.SheetNames.slice(0, 5)) {
    const sheet = wb.Sheets[name];
    for (const r of XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: "" })) {
      const cells = r.map((v) => (v instanceof Date ? `${v.getFullYear()}-${v.getMonth() + 1}-${v.getDate()}` : typeof v === "number" ? (Number.isInteger(v) ? v.toFixed(0) : String(v)) : String(v ?? "").trim()));
      if (cells.some((c) => c)) rows.push(cells);
    }
  }
  return rows;
}

export async function readStatementFile(buf: Buffer): Promise<{ kind: StatementKind; statement: Statement }> {
  const kind = statementKind(buf);
  if (kind === "pdf") return { kind, statement: statementFromLines(await pdfLines(buf)) };
  if (kind === "excel") return { kind, statement: statementFromRows(excelRows(buf)) };
  return { kind, statement: statementFromRows(parseCsv(buf.toString("utf8"))) };
}
