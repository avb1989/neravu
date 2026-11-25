import { createHmac, timingSafeEqual } from "node:crypto";
import { ID_TYPES } from "./format";

// Verhoeff's check: the last digit of an Aadhaar number is worked out from the other eleven, so a digit read wrongly (or two swapped) is caught.
const D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
const INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/** Does this string of digits pass Verhoeff's check? */
export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  [...digits].reverse().forEach((ch, i) => {
    c = D[c][P[i % 8][Number(ch)]];
  });
  return c === 0;
}

/** The check digit that makes these digits pass (used to build test numbers). */
export function verhoeffCheckDigit(digits: string): number {
  let c = 0;
  [...digits].reverse().forEach((ch, i) => {
    c = D[c][P[(i + 1) % 8][Number(ch)]];
  });
  return INV[c];
}

/** A real Aadhaar number: 12 digits, not starting with 0 or 1, and the check digit fits. */
export const aadhaarValid = (digits: string): boolean => /^[2-9]\d{11}$/.test(digits) && verhoeffValid(digits);

/**
 * Tidy an ID number read from a photo, by type. Returns null when it does not look like that kind of
 * ID at all, so a misread is never saved as if it were real.
 */
export function normalizeIdNumber(type: string | null, raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.toUpperCase().replace(/[^A-Z0-9X]/g, "");
  if (type === "Aadhaar") {
    // 12 digits that pass the check, or masked like XXXXXXXX1234 (only the last four can be seen, so no check is possible).
    if (!/^[0-9X]{8}[0-9]{4}$/.test(s)) return null;
    if (!s.includes("X") && !aadhaarValid(s)) return null;
    return `${s.slice(0, 4)} ${s.slice(4, 8)} ${s.slice(8)}`;
  }
  if (type === "PAN") return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(s) ? s : null;
  if (type === "Passport") return /^[A-Z][0-9]{7}$/.test(s) ? s : null;
  // Any other kind of ID is not accepted.
  return null;
}

/** The holder's name as people write it: "RAMESH KUMAR" becomes "Ramesh Kumar". Null when it does not look like a name. */
export function cleanName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}.'\- ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (s.length < 2 || s.length > 80 || !/\p{L}{2}/u.test(s)) return null;
  // Capital letters only (PAN and passports print names so): make it Title Case. A mixed-case name is left as printed.
  const shout = s === s.toUpperCase() && s !== s.toLowerCase();
  return shout ? s.toLowerCase().replace(/(^|[ \-'])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase()) : s;
}

/** Male or Female from what an Aadhaar card prints ("MALE", "M", "Female"). Anything else (the card also has a third option): null, and the person picks. */
export function cleanGender(raw: string | null | undefined): "MALE" | "FEMALE" | null {
  const g = (raw ?? "").trim().toUpperCase();
  return g === "MALE" || g === "M" ? "MALE" : g === "FEMALE" || g === "F" ? "FEMALE" : null;
}

export const asIdType = (t: unknown): string | null => (typeof t === "string" && (ID_TYPES as readonly string[]).includes(t) ? t : null);

function secret(): string {
  return process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16 ? process.env.AUTH_SECRET : "neravu-dev-only-secret-do-not-use";
}

/** What the server read from a photo, signed, so the form can carry it to the save step unchanged. */
export function signIdRead(photoSha: string, type: string | null, number: string | null): string {
  return createHmac("sha256", secret()).update(`id|${photoSha}|${type ?? ""}|${number ?? ""}`).digest("hex");
}

export function verifyIdRead(photoSha: string, type: string | null, number: string | null, sig: string): boolean {
  const want = Buffer.from(signIdRead(photoSha, type, number), "hex");
  const got = Buffer.from(/^[0-9a-f]{64}$/.test(sig) ? sig : "", "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}
