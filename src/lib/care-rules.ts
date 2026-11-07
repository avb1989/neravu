// Pure rules for the care log: what a photo or message most likely is, which choices to offer, and the
// lines of the daily WhatsApp messages. No database here, so it is easy to test.
import { addDays, diffDays } from "./dates";
import { dueState } from "./upkeep";

export const CARE_KINDS = ["HOUSEKEEPING", "SERVICE", "EXPENSE", "PROBLEM", "EQUIPMENT"] as const;
export type CareKind = (typeof CARE_KINDS)[number];
export const asCareKind = (k: unknown): CareKind | null => ((CARE_KINDS as readonly string[]).includes(String(k)) ? (k as CareKind) : null);

export type Proof = "BILL" | "PHOTO" | "TAP";
export const proofFor = (hasPhoto: boolean, isBill: boolean): Proof => (hasPhoto ? (isBill ? "BILL" : "PHOTO") : "TAP");

/** Bill follow-up: work paid for without a bill needs one; a bill or no cost needs nothing. */
export const billStateFor = (amount: number | null | undefined, isBill: boolean): "NEEDED" | null => (amount && amount > 0 && !isBill ? "NEEDED" : null);

/** What the reader saw, after checking every id against the PG's own lists. */
export type CareRead = {
  kind: "bill" | "work" | "broken" | "tag" | "other";
  what: string | null;
  amount: number | null;
  vendor: string | null;
  date: string | null; // YYYY-MM-DD on the bill
  serviceId: string | null;
  checklistId: string | null;
  assetId: string | null;
  nextDate: string | null; // YYYY-MM-DD: next service / warranty / AMC end read from a bill or tag
  dateKind: "warranty" | "amc" | "service" | null;
};

export type CareGuess =
  | { kind: "SERVICE"; jobId: string; amount: number | null; isBill: boolean; nextDate: string | null }
  | { kind: "HOUSEKEEPING"; checklistId: string }
  | { kind: "EQUIPMENT"; assetId: string; field: "warrantyUntil" | "amcUntil"; date: string }
  | { kind: "PROBLEM"; title: string }
  | { kind: "EXPENSE"; amount: number | null; isBill: boolean }
  | null;

/**
 * The most likely type. A bill for a known service is that service; a tag with a date updates the
 * equipment; a photo of work is the service or checklist it shows; anything else is asked.
 */
export function guessCare(r: CareRead): CareGuess {
  const isBill = r.kind === "bill";
  if (r.serviceId && (isBill || r.kind === "work" || r.kind === "tag")) {
    return { kind: "SERVICE", jobId: r.serviceId, amount: r.amount, isBill, nextDate: r.dateKind === "service" ? r.nextDate : null };
  }
  if (r.assetId && r.nextDate && (r.dateKind === "warranty" || r.dateKind === "amc") && (r.kind === "tag" || isBill)) {
    return { kind: "EQUIPMENT", assetId: r.assetId, field: r.dateKind === "warranty" ? "warrantyUntil" : "amcUntil", date: r.nextDate };
  }
  if (r.kind === "broken") return { kind: "PROBLEM", title: r.what?.trim() || "" };
  if (isBill) return { kind: "EXPENSE", amount: r.amount, isBill: true };
  if (r.kind === "work" && r.checklistId) return { kind: "HOUSEKEEPING", checklistId: r.checklistId };
  return null;
}

type Job = { id: string; title: string; nextDue: Date; remindDays: number; vendorName: string | null; vendorPhone: string | null };
type Ck = { id: string; title: string };

/**
 * The "What is this for?" choices, at most 10 (a WhatsApp list): checklists, then services that are
 * late, due or coming up, then others, then Expense only and Something broken. Codes: h:<id>, s:<id>, x, p.
 */
export function careOptions(checklists: Ck[], jobs: Job[], asOf: Date): string[] {
  const rank = { late: 0, due: 1, soon: 2, later: 3 } as const;
  const sorted = [...jobs].sort((a, b) => {
    const da = dueState(a.nextDue, a.remindDays, asOf);
    const db = dueState(b.nextDue, b.remindDays, asOf);
    return rank[da.state] - rank[db.state] || a.nextDue.getTime() - b.nextDue.getTime();
  });
  const cks = checklists.slice(0, 3).map((c) => `h:${c.id}`);
  const room = 10 - 2 - cks.length;
  return [...cks, ...sorted.slice(0, room).map((j) => `s:${j.id}`), "x", "p"];
}

/** Services the caretaker should hear about today: late, due, or in their heads-up window. */
export function jobsToMention<J extends Job>(jobs: J[], asOf: Date) {
  return jobs
    .map((j) => ({ j, d: dueState(j.nextDue, j.remindDays, asOf) }))
    .filter((x) => x.d.state !== "later")
    .sort((a, b) => a.j.nextDue.getTime() - b.j.nextDue.getTime());
}

/** Days late (0 = due today, negative = not yet). */
export const daysLate = (nextDue: Date, asOf: Date) => diffDays(asOf, nextDue);

/** The late alert to the owner goes once, on the day a service becomes this many days late. */
export const LATE_ALERT_DAYS = 3;
/** Daily checklists missed this many days in a row alert the owner. */
export const MISSED_ALERT_DAYS = 3;
/** Morning reminders about a missing bill before it is left to the owner. */
export const BILL_ASKS = 2;
/** Equipment warranty / AMC reminders, in days before the end. */
export const ASSET_REMIND_DAYS = [30, 7, 0];

/** Were the last `n` days before `asOf` (not counting today) all left unfinished? */
export function missedInARow(doneDays: Set<string>, asOf: Date, n: number, since: Date): boolean {
  for (let i = 1; i <= n; i++) {
    const d = addDays(asOf, -i);
    if (d < since) return false; // the checklist did not exist yet
    if (doneDays.has(d.toISOString().slice(0, 10))) return false;
  }
  return true;
}

/** WhatsApp template values cannot hold new lines, so the lines are joined with a bullet. */
export const joinLines = (lines: string[], max = 900) => {
  let out = "";
  for (const l of lines) {
    const next = out ? `${out} • ${l}` : l;
    if (next.length > max) return `${out} …`;
    out = next;
  }
  return out;
};

/** Short "3:03 PM" in India time. */
export const clock = (d: Date, timeZone = process.env.APP_TIMEZONE ?? "Asia/Kolkata") =>
  new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone }).format(d).toUpperCase();

/** Pull a rupee amount out of a short message: "tank done 1500", "₹1,500 paid". */
export function amountIn(text: string | null | undefined): number | null {
  const m = /(?:₹|rs\.?\s*)?(\d{1,3}(?:,\d{2,3})+|\d{2,7})(?!\s*(?:am|pm|th|st|nd|rd))/i.exec(text ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return n > 0 && n <= 10_000_000 ? n : null;
}

/** Ids are offered to the reader as short codes (S1, C1, E1) and mapped back; anything else is dropped. */
export type CareCodes = { S: string[]; C: string[]; E: string[] };
const codeTo = (code: unknown, list: string[], letter: string): string | null => {
  const m = typeof code === "string" ? new RegExp(`^${letter}(\\d{1,3})$`).exec(code.trim().toUpperCase()) : null;
  return m ? (list[Number(m[1]) - 1] ?? null) : null;
};
const isoDate = (v: unknown): string | null => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
};

/** Validate what the reader returned. Untrusted: kinds, codes, dates and amounts are all checked. */
export function parseCareRead(raw: unknown, codes: CareCodes): CareRead {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const kind = ["bill", "work", "broken", "tag", "other"].includes(String(r.kind)) ? (r.kind as CareRead["kind"]) : "other";
  const amt = typeof r.amount === "number" && Number.isFinite(r.amount) && r.amount > 0 && r.amount <= 10_000_000 ? Math.round(r.amount) : null;
  const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) || null : null);
  const dk = ["warranty", "amc", "service"].includes(String(r.date_kind)) ? (r.date_kind as CareRead["dateKind"]) : null;
  const next = isoDate(r.next_date);
  return {
    kind,
    what: text(r.what, 120),
    amount: amt,
    vendor: text(r.vendor, 120),
    date: isoDate(r.date),
    serviceId: codeTo(r.service, codes.S, "S"),
    checklistId: codeTo(r.checklist, codes.C, "C"),
    assetId: codeTo(r.equipment, codes.E, "E"),
    nextDate: next,
    dateKind: next ? dk : null,
  };
}
