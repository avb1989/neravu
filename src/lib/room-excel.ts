import * as XLSX from "xlsx";
import { MAX_BULK, type RoomDraft } from "./room-gen";

/** What the file says about the PG itself (not a room): what a tenant pays on joining, and the area. Any can be missing. */
export type PgFacts = { advance: number | null; refundable: number | null; area: string | null };

/** Rooms read from an Excel (or CSV) file: Room, Floor, Beds, Rent per bed, and optionally Gender, Deposit and Refund expected for each room; plus the PG's advance, refundable part and area when the file has them. */
export type RoomsExcel = { rows: RoomDraft[]; gender: "MALE" | "FEMALE" | null; sheet: string; facts: PgFacts };
export type RoomsExcelError = "unreadable" | "noHeader" | "empty" | "tooMany";

const ROOM = /^(room|rooms|room\s*(no|no\.|number|name)|number|flat|unit)$/i;
const BEDS = /(beds?|sharing)/i;
const RENT = /rent/i;
const REFUND = /refund/i;
const DEPOSIT = /(deposit|advance)/i;
const FLOOR = /floor/i;
const GENDER = /(gender|who may stay)/i;

const clean = (v: unknown) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : String(v)) : String(v ?? "").trim());
const toInt = (s: string) => {
  const v = Number(s.replace(/[,₹\s]|rs\.?/gi, ""));
  return s.trim() !== "" && Number.isFinite(v) ? Math.trunc(v) : undefined;
};
const genderOf = (s: string): "MALE" | "FEMALE" | null => {
  const g = s.trim().toLowerCase();
  if (/^(m|male|men|gents?|boys?)\b/.test(g)) return "MALE";
  if (/^(f|female|women|ladies|lady|girls?)\b/.test(g)) return "FEMALE";
  return null;
};

/**
 * The PG's own facts: rows of "label, value" anywhere in the file, such as "Advance (₹)  4000", "Refundable part of the advance (₹)  2000" and
 * "Area  JP Nagar". The Details sheet of the files made from the owner's notebook has them.
 */
export function readPgFacts(wb: XLSX.WorkBook): PgFacts {
  const facts: PgFacts = { advance: null, refundable: null, area: null };
  for (const name of wb.SheetNames.slice(0, 8)) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: "" });
    for (const r of raw) {
      for (let c = 0; c < Math.min(r.length - 1, 3); c++) {
        const label = clean(r[c]);
        const value = clean(r[c + 1]);
        if (!label || !value) continue;
        if (/^refundable/i.test(label) || /refundable (part|deposit|amount)/i.test(label)) {
          facts.refundable ??= toInt(value) ?? null;
        } else if (/^(advance|security deposit|deposit)\b/i.test(label)) {
          facts.advance ??= toInt(value) ?? null;
        } else if (/^(area|locality)$/i.test(label)) {
          facts.area ??= value.slice(0, 120);
        }
      }
    }
  }
  return facts;
}

/**
 * Read the rooms from a spreadsheet. The first row that has a Room, a Beds and a Rent heading starts the table; the rows under it are the rooms.
 * A "Total" row and empty rows are skipped. A value that cannot be read becomes 0, so the preview shows it as a problem to fix.
 */
export function readRoomsExcel(buf: Buffer): RoomsExcel | { error: RoomsExcelError } {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer" });
  } catch {
    return { error: "unreadable" };
  }
  let found = false;
  const facts = readPgFacts(wb);
  for (const name of wb.SheetNames.slice(0, 8)) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: "" });
    for (let h = 0; h < Math.min(raw.length, 15); h++) {
      const head = raw[h].map(clean);
      const room = head.findIndex((c) => ROOM.test(c));
      const beds = head.findIndex((c) => BEDS.test(c));
      const rent = head.findIndex((c) => RENT.test(c));
      if (room < 0 || beds < 0 || rent < 0) continue;
      found = true;
      const floor = head.findIndex((c) => FLOOR.test(c));
      // Optional per-room columns: the deposit (advance) paid on joining, and the refund expected on leaving.
      const refCol = head.findIndex((c) => REFUND.test(c));
      const depCol = head.findIndex((c, i) => i !== refCol && DEPOSIT.test(c) && !RENT.test(c));
      const gcol = head.findIndex((c) => GENDER.test(c));
      const rows: RoomDraft[] = [];
      const genders = new Set<string>();
      for (const r of raw.slice(h + 1)) {
        const number = clean(r[room]);
        if (!number || /^total/i.test(number)) continue;
        if (rows.length >= MAX_BULK) return { error: "tooMany" };
        const f = floor >= 0 ? clean(r[floor]) : "";
        rows.push({
          number,
          floor: f || null,
          sharing: toInt(clean(r[beds])) ?? 0,
          rent: toInt(clean(r[rent])) ?? 0,
          ...(depCol >= 0 ? { advance: toInt(clean(r[depCol])) ?? null } : {}),
          ...(refCol >= 0 ? { refundable: toInt(clean(r[refCol])) ?? null } : {}),
        });
        if (gcol >= 0) {
          const g = genderOf(clean(r[gcol]));
          if (g) genders.add(g);
        }
      }
      if (!rows.length) continue;
      return { rows, gender: genders.size === 1 ? ([...genders][0] as "MALE" | "FEMALE") : null, sheet: name, facts };
    }
  }
  return { error: found ? "empty" : "noHeader" };
}
