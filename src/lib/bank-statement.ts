// Comparing the UPI payments Neravu recorded with a bank statement. Both the UTR and the exact amount must agree.
// Only CSV is read here (every bank can export one; Excel can "Save as CSV"). Pure functions, no database.

/** Split CSV text into rows of cells. Handles quotes, and , ; or tab as the separator. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const first = src.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const sep = [",", ";", "\t", "|"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
  return rows;
}

/** "₹ 1,234.50", "1234.5 Cr" -> 123450 paise. Not a number -> null. */
export function toPaise(cell: string): number | null {
  const s = cell.replace(/[₹\s,]|rs\.?|inr|cr\b|dr\b/gi, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

export type StatementRow = { text: string; credit: number | null; numbers: number[] };
export type Statement = { rows: StatementRow[]; creditColumn: boolean };

/** Read a CSV statement. */
export const parseStatement = (csv: string): Statement => statementFromRows(parseCsv(csv));

/** A PDF statement: only lines of text, no columns, so amounts are matched by the exact amount appearing on the line. */
export const statementFromLines = (lines: string[]): Statement => statementFromRows(lines.filter((l) => l.trim()).map((l) => [l.trim()]));

/** Read a statement already split into cells (CSV or a spreadsheet): the text of every line (to find a UTR in), and its credit / deposit amount when there is such a column. */
export function statementFromRows(all: string[][]): Statement {
  let creditCol = -1;
  let headerAt = -1;
  for (let i = 0; i < Math.min(all.length, 60); i++) {
    const c = all[i].findIndex((x) => /^(credit|deposit|cr\b|credit amount|deposits?\b|amount credited)/i.test(x.trim()) && !/debit|withdraw/i.test(x));
    if (c >= 0) { creditCol = c; headerAt = i; break; }
  }
  const rows = all.slice(headerAt + 1).map((cells) => ({
    text: cells.join(" "),
    credit: creditCol >= 0 ? toPaise(cells[creditCol] ?? "") : null,
    numbers: cells.flatMap((c) => (cells.length === 1 ? c.split(/\s+/) : [c])).map(toPaise).filter((n): n is number => n !== null),
  }));
  return { rows, creditColumn: creditCol >= 0 };
}

export type CheckPayment = { id: number; utr: string | null; exactPaise: number; creditedRupees: number };
export type CheckStatus = "MATCHED" | "MISSING" | "SHORT" | "MORE" | "AMOUNT_UNREAD" | "NO_UTR";
export type CheckResult = {
  id: number;
  status: CheckStatus;
  /** What the bank shows for that UTR, when it could be read. */
  bankPaise: number | null;
  /** Rupees to add to the tenant's dues: the part that did not arrive. */
  addRupees: number;
};

/**
 * Compare each payment with the statement by its UTR and its exact amount.
 * MATCHED: the UTR is there with the same amount. MISSING: no such UTR, so the whole credited amount goes back on the dues.
 * SHORT: the bank got less; the part that is missing goes back on the dues. MORE: the bank got more (nothing is added).
 */
export function compareWithStatement(payments: CheckPayment[], st: Statement): CheckResult[] {
  return payments.map((p): CheckResult => {
    if (!p.utr) return { id: p.id, status: "NO_UTR", bankPaise: null, addRupees: 0 };
    const hits = st.rows.filter((r) => r.text.includes(p.utr!));
    if (!hits.length) return { id: p.id, status: "MISSING", bankPaise: null, addRupees: p.creditedRupees };
    const exact = hits.find((r) => r.credit === p.exactPaise || (r.credit === null && r.numbers.includes(p.exactPaise)));
    if (exact) return { id: p.id, status: "MATCHED", bankPaise: p.exactPaise, addRupees: 0 };
    const bank = hits.map((r) => r.credit).find((c): c is number => c !== null && c > 0) ?? null;
    if (bank === null) return { id: p.id, status: "AMOUNT_UNREAD", bankPaise: null, addRupees: 0 };
    if (bank < p.exactPaise) return { id: p.id, status: "SHORT", bankPaise: bank, addRupees: Math.ceil((p.exactPaise - bank) / 100) };
    return { id: p.id, status: "MORE", bankPaise: bank, addRupees: 0 };
  });
}
