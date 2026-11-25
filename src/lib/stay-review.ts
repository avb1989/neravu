import { phoneKey } from "./join";

/**
 * What the manager looks at when current tenants send their details (the "already live here" link). A card with no flag can be added with the others
 * in one go; a flagged one is opened by itself. Everything here is plain logic, so it is tested without a database.
 */
export type StayClaim = {
  id: string;
  name: string;
  phone: string;
  idNumber: string | null;
  roomNumber: string;
  bedLabel: string;
  /** The room's listed rent per bed. */
  listedRent: number;
  rent: number;
  deposit: number;
  moveInDate: Date | null;
};

export type StayFlagKey = "dupId" | "dupPhone" | "rentDiffers" | "depositOdd" | "sinceBad" | "idUnread";
export type StayFlag = { key: StayFlagKey; params?: Record<string, string | number> };

export type StayContext = {
  /** ID numbers and phone keys of tenants already in Neravu (staying). */
  tenantIds: Set<string>;
  tenantPhones: Set<string>;
  /** How many waiting claims carry each ID number / phone key. */
  waitingIds: Map<string, number>;
  waitingPhones: Map<string, number>;
  today: Date;
};

const YEAR = 365 * 24 * 3600 * 1000;

export function stayFlags(c: StayClaim, ctx: StayContext): StayFlag[] {
  const out: StayFlag[] = [];
  const id = c.idNumber?.replace(/\s+/g, "") ?? "";
  if (!id) out.push({ key: "idUnread" });
  else if (ctx.tenantIds.has(id) || (ctx.waitingIds.get(id) ?? 0) > 1) out.push({ key: "dupId" });
  const pk = phoneKey(c.phone);
  if (ctx.tenantPhones.has(pk) || (ctx.waitingPhones.get(pk) ?? 0) > 1) out.push({ key: "dupPhone" });
  if (c.listedRent > 0 && c.rent !== c.listedRent) out.push({ key: "rentDiffers", params: { rent: c.rent, listed: c.listedRent } });
  if (c.deposit <= 0 || c.deposit > c.rent * 6) out.push({ key: "depositOdd", params: { deposit: c.deposit, rent: c.rent } });
  if (!c.moveInDate || c.moveInDate.getTime() > ctx.today.getTime() || ctx.today.getTime() - c.moveInDate.getTime() > 10 * YEAR) out.push({ key: "sinceBad" });
  return out;
}

export function idCounts(values: (string | null)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of values) {
    const k = v?.replace(/\s+/g, "");
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

export function phoneCounts(values: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of values) {
    const k = phoneKey(v);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** The batch the manager is about to add: the numbers they compare with their register. */
export function batchTotals(rows: { rent: number; deposit: number }[]): { count: number; rent: number; deposit: number } {
  return { count: rows.length, rent: rows.reduce((n, r) => n + r.rent, 0), deposit: rows.reduce((n, r) => n + r.deposit, 0) };
}

// ---------------------------------------------------------------- the register (Excel)

export type RegisterRow = { room: string; bed: string; name: string; rent: number | null; deposit: number | null };

const HEADS: Record<keyof RegisterRow, string[]> = {
  room: ["room", "roomno", "roomnumber", "room#", "rm"],
  bed: ["bed", "bedno", "bednumber", "bedlabel", "cot"],
  name: ["name", "tenant", "tenantname", "guest", "guestname", "resident"],
  rent: ["rent", "monthlyrent", "rentamount", "rentpm", "monthly", "rentpermonth"],
  deposit: ["deposit", "advance", "securitydeposit", "securityadvance"],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]/g, "");
export const money = (v: string): number | null => {
  const n = Number(v.replace(/[₹,\s]|rs\.?/gi, ""));
  return Number.isFinite(n) && v.trim() !== "" ? Math.round(n) : null;
};

/** Rows of an Excel sheet (as text) to register rows: the header row is found by its column names, anywhere in the first 15 rows. */
export function registerFromRows(rows: string[][]): { rows: RegisterRow[] } | { error: "noHeader" | "noRent" | "empty" } {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cells = rows[i].map(squash);
    const col: Partial<Record<keyof RegisterRow, number>> = {};
    for (const k of Object.keys(HEADS) as (keyof RegisterRow)[]) {
      const at = cells.findIndex((c) => HEADS[k].includes(c));
      if (at >= 0) col[k] = at;
    }
    if (Object.keys(col).length < 2 || (col.room === undefined && col.name === undefined)) continue;
    if (col.rent === undefined) return { error: "noRent" };
    const out: RegisterRow[] = [];
    for (const r of rows.slice(i + 1)) {
      const get = (k: keyof RegisterRow) => (col[k] === undefined ? "" : String(r[col[k]!] ?? "").trim());
      const rent = money(get("rent"));
      if (!get("room") && !get("name")) continue;
      out.push({ room: get("room"), bed: get("bed"), name: get("name"), rent, deposit: money(get("deposit")) });
    }
    return out.length ? { rows: out } : { error: "empty" };
  }
  return { error: "noHeader" };
}

export type RegisterMatch =
  | { id: string; status: "MATCH"; reg: { rent: number | null; deposit: number | null } }
  | { id: string; status: "DIFF"; reg: { rent: number | null; deposit: number | null }; diffs: ("rent" | "deposit" | "name")[] }
  | { id: string; status: "MISSING" };

const roomKey = (s: string) => squash(s).replace(/^room/, "");
const bedKey = (s: string) => squash(s).replace(/^bed/, "");
const firstName = (s: string) => squash(s.trim().split(/\s+/)[0] ?? "");

/**
 * Compare each waiting claim with the register. A claim is found by room and bed; when the register has no bed column, by room and first name; and
 * as a last try, by first name alone when only one row has it. It matches when the rent (and the deposit, if the register has one) are the same.
 */
export function matchRegister(reg: RegisterRow[], claims: StayClaim[]): { matches: RegisterMatch[]; notClaimed: RegisterRow[] } {
  const used = new Set<number>();
  const matches: RegisterMatch[] = claims.map((c) => {
    const byBed = reg.findIndex((r, i) => !used.has(i) && r.bed && roomKey(r.room) === roomKey(c.roomNumber) && bedKey(r.bed) === bedKey(c.bedLabel));
    const byRoomName = byBed >= 0 ? -1 : reg.findIndex((r, i) => !used.has(i) && !r.bed && r.name && roomKey(r.room) === roomKey(c.roomNumber) && firstName(r.name) === firstName(c.name));
    const sameName = reg.map((r, i) => (!used.has(i) && r.name && firstName(r.name) === firstName(c.name) ? i : -1)).filter((i) => i >= 0);
    const byName = byBed >= 0 || byRoomName >= 0 ? -1 : sameName.length === 1 ? sameName[0] : -1;
    const at = byBed >= 0 ? byBed : byRoomName >= 0 ? byRoomName : byName;
    if (at < 0) return { id: c.id, status: "MISSING" as const };
    used.add(at);
    const r = reg[at];
    const diffs: ("rent" | "deposit" | "name")[] = [];
    if (r.rent !== null && r.rent !== c.rent) diffs.push("rent");
    if (r.rent === null) diffs.push("rent");
    if (r.deposit !== null && r.deposit !== c.deposit) diffs.push("deposit");
    if (r.name && byBed >= 0 && firstName(r.name) !== firstName(c.name)) diffs.push("name");
    const regv = { rent: r.rent, deposit: r.deposit };
    return diffs.length ? { id: c.id, status: "DIFF" as const, reg: regv, diffs } : { id: c.id, status: "MATCH" as const, reg: regv };
  });
  return { matches, notClaimed: reg.filter((_, i) => !used.has(i)) };
}
