import "server-only";
import * as XLSX from "xlsx";
import { registerFromRows, type RegisterRow } from "./stay-review";

/** The PG's own register as an Excel file (xlsx or the older xls). Only Excel for now: look at the file itself, not its name. */
export function isExcel(head: Buffer): boolean {
  return head.subarray(0, 2).toString("latin1") === "PK" || head.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
}

export function readRegisterExcel(buf: Buffer): { rows: RegisterRow[] } | { error: "notExcel" | "noHeader" | "noRent" | "empty" | "unreadable" } {
  if (!isExcel(buf)) return { error: "notExcel" };
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  } catch {
    return { error: "unreadable" };
  }
  let last: "noHeader" | "noRent" | "empty" = "noHeader";
  const all: RegisterRow[] = [];
  for (const name of wb.SheetNames.slice(0, 8)) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: "" });
    const rows = raw.map((r) => r.map((v) => (typeof v === "number" ? (Number.isInteger(v) ? v.toFixed(0) : String(v)) : v instanceof Date ? "" : String(v ?? "").trim()))).filter((r) => r.some((c) => c));
    const got = registerFromRows(rows);
    if ("rows" in got) all.push(...got.rows);
    else if (got.error !== "noHeader") last = got.error;
  }
  return all.length ? { rows: all.slice(0, 1000) } : { error: last };
}
