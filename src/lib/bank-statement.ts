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

export type StatementRow = { text: string; credit: number | null; numbers: number[]; date?: Date | null };
export type Statement = { rows: StatementRow[]; creditColumn: boolean };

/** Read a CSV statement. */
export const parseStatement = (csv: string): Statement => statementFromRows(parseCsv(csv));

const STARTS_WITH_DATE = /^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/. -](\d{1,2}|[A-Za-z]{3,9})[/. ,-]+\d{2,4})(?!\d)/;

/**
 * A PDF statement shows one payment over several lines: the date and the amounts on the first, the rest of the narration (often with the UTR)
 * on the next lines. Lines that do not start with a date belong to the payment above them. If fewer than two lines start with a date the
 * statement is not laid out that way, and every line stays on its own.
 */
export function groupStatementLines(lines: string[]): string[] {
  const clean = lines.map((l) => l.trim()).filter(Boolean);
  if (clean.filter((l) => STARTS_WITH_DATE.test(l)).length < 2) return clean;
  const out: string[] = [];
  for (const l of clean) {
    if (STARTS_WITH_DATE.test(l) || out.length === 0) out.push(l);
    else out[out.length - 1] += " " + l;
  }
  return out;
}

/**
 * A PDF statement: only lines of text, no columns, so amounts are matched by the exact amount appearing on the payment's lines. There is no header row to
 * find (a line that merely starts with "Deposit" or "Credit" must never cut the statement short).
 */
export const statementFromLines = (lines: string[]): Statement => ({
  creditColumn: false,
  rows: groupStatementLines(lines).map((text) => ({ text, date: findDate(text), credit: null, numbers: text.split(/\s+/).map(toPaise).filter((n): n is number => n !== null) })),
});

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
    date: findDate(cells.join(" ")),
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


const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const utc = (y: number, m: number, d: number): Date | null => {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? dt : null;
};

/** The first date written on a statement line: 2026-11-15, 15/11/2026, 15-11-26, 15.11.2026, 15 Nov 2026, 15-Nov-26. India writes the day first. */
export function findDate(text: string): Date | null {
  let m = /(?<!\d)(20\d{2})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(text);
  if (m) return utc(+m[1], +m[2], +m[3]);
  m = /(?<!\d)(\d{1,2})[/-](\d{1,2})[/-](20\d{2}|\d{2})(?!\d)/.exec(text);
  if (m) return utc(+m[3], +m[2], +m[1]);
  m = /(?<!\d)(\d{1,2})\.(\d{1,2})\.(20\d{2})(?!\d)/.exec(text);
  if (m) return utc(+m[3], +m[2], +m[1]);
  m = /(?<!\d)(\d{1,2})[ -]([A-Za-z]{3})[A-Za-z]*[ ,-]+(20\d{2}|\d{2})(?!\d)/.exec(text);
  if (m && MONTHS[m[2].toLowerCase()]) return utc(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  return null;
}

/** The first and last dates the statement shows, or null when none could be read. */
export function statementCoverage(st: Statement): { first: Date; last: Date } | null {
  let first: Date | null = null;
  let last: Date | null = null;
  for (const r of st.rows) {
    const d = r.date ?? null;
    if (!d) continue;
    if (!first || d < first) first = d;
    if (!last || d > last) last = d;
  }
  return first && last ? { first, last } : null;
}

/**
 * Can the statement tell us a payment made on `paidOn` is missing? Only when it covers that day and carries on past it
 * (a statement that stops on the day itself may have been downloaded before the credit came). Otherwise the payment was
 * simply not looked at: the person who downloaded the statement chose the wrong dates, not the tenant.
 */
export function statementCovers(cov: { first: Date; last: Date } | null, paidOn: Date): boolean {
  return !!cov && paidOn >= cov.first && paidOn < cov.last;
}
