import { addDays } from "./dates";

/** The notice period an owner can set, in days. */
export const NOTICE_MIN = 1;
export const NOTICE_MAX = 90;
export const NOTICE_DEFAULT = 30;

/** A whole number of days inside the allowed range, or null. */
export function asNoticeDays(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isInteger(n) && n >= NOTICE_MIN && n <= NOTICE_MAX ? n : null;
}

/** The earliest move-out date for someone giving notice on `from`. */
export function earliestMoveOut(noticeDays: number, from: Date): Date {
  return addDays(from, noticeDays);
}

/** The agreement is waiting for this tenant when they last agreed to a different number of days than today's. */
export function agreementPending(agreementDays: number | null | undefined, noticeDays: number): boolean {
  return agreementDays != null && agreementDays !== noticeDays;
}
