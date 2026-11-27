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

/** Why a statement could not be read in a way the owner can fix. */
export class StatementReadError extends Error {
  constructor(public code: "password" | "wrong-password" | "scanned" | "excel-password") {
    super(code);
  }
}

/** Text of a PDF, line by line (the pieces of text that sit at about the same height are one line). A PDF with a password needs it. */
async function pdfLines(buf: Buffer, password?: string): Promise<string[]> {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buf), password ? { password } : {});
  } catch (e) {
    const err = e as { name?: string; code?: number; message?: string };
    // pdf.js: code 1 = a password is needed, 2 = the one given is wrong.
    if (err.name === "PasswordException" || /password/i.test(err.message ?? "")) throw new StatementReadError(password || err.code === 2 ? "wrong-password" : "password");
    throw e;
  }
  const out: string[] = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 200); n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const items: { x: number; y: number; s: string }[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      items.push({ x: it.transform[4], y: it.transform[5], s: it.str });
    }
    // Top to bottom; pieces whose height differs by a hair (a bigger font, a slightly raised amount) still belong to one line.
    items.sort((a, b) => b.y - a.y);
    const lines: { y: number; cells: { x: number; s: string }[] }[] = [];
    for (const it of items) {
      const line = lines.find((l) => Math.abs(l.y - it.y) <= 3);
      if (line) line.cells.push({ x: it.x, s: it.s });
      else lines.push({ y: it.y, cells: [{ x: it.x, s: it.s }] });
    }
    for (const l of lines) out.push(l.cells.sort((a, b) => a.x - b.x).map((c) => c.s).join(" "));
  }
  // Pages with no text at all: a scan or a photo of the statement. There is nothing to read.
  if (out.length === 0) throw new StatementReadError("scanned");
  return out;
}

/** Every sheet of an Excel file as rows of text. Numbers are written in full, so a 12-digit UTR is not shortened to 6.3E+11. */
function excelRows(buf: Buffer): string[][] {
  let wb;
  try {
    wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  } catch (e) {
    if (/password|encrypt/i.test((e as Error).message)) throw new StatementReadError("excel-password");
    throw e;
  }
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

export async function readStatementFile(buf: Buffer, opts: { password?: string } = {}): Promise<{ kind: StatementKind; statement: Statement }> {
  const kind = statementKind(buf);
  if (kind === "pdf") return { kind, statement: statementFromLines(await pdfLines(buf, opts.password)) };
  if (kind === "excel") return { kind, statement: statementFromRows(excelRows(buf)) };
  return { kind, statement: statementFromRows(parseCsv(buf.toString("utf8"))) };
}
