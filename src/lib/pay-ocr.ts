// Reads a payment screenshot from plain OCR text (no AI): amount, UTR, payee UPI id, status, app.
// Used as the cheap first pass. When it is confident about all of them the picture needs no vision model;
// when it is not, the vision model reads it as before. Pure text in, fields out, so it is easy to test.

import { samePayee, type PaymentRead } from "./proof-check";

export type OcrRead = {
  /** What was found. Fields that were not found are null. */
  read: Pick<PaymentRead, "amount" | "utr" | "status" | "app"> & { payeeUpis: string[] };
  /** Amount, a 12-digit UTR and a success status were all found: safe to use without the vision model. */
  confident: boolean;
};

const APPS: [RegExp, string][] = [
  [/google\s*pay|g\s*pay|gpay/i, "GPay"],
  [/phone\s*pe/i, "PhonePe"],
  [/paytm/i, "Paytm"],
  [/\bbhim\b/i, "BHIM"],
];

// OCR often splits a long number into groups ("4021 8830 1127") or puts a space after the label.
const squeeze = (s: string) => s.replace(/(\d)[  ]+(?=\d)/g, "$1");

function findAmount(text: string): number | null {
  // The rupee sign is read as ₹, Rs, INR, and sometimes as a stray 2, % or T in front of the number.
  const found: number[] = [];
  for (const m of text.matchAll(/(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi)) found.push(Number(m[1].replace(/,/g, "")));
  const ok = found.filter((n) => Number.isFinite(n) && n > 0 && n < 10_000_000);
  // The first amount on the screen is the amount paid; later ones are fees, balances and cashback.
  return ok.length ? Math.round(ok[0] * 100) / 100 : null;
}

function findUtr(text: string): string | null {
  const t = squeeze(text);
  // 1) A 12-digit number on the line of, or just after, a UTR / reference label.
  const labelled = /(?:utr|upi\s*(?:transaction|ref(?:erence)?)\s*(?:id|no\.?|number)?|transaction\s*id|ref(?:erence)?\s*(?:no\.?|number|id)?)\s*[:#-]?\s*\n?\s*([0-9]{12})\b/i.exec(t);
  if (labelled) return labelled[1];
  // 2) Any 12-digit number that is not part of a longer one. A phone number has 10 digits and a card or account number more.
  const any = /(?<![0-9])([0-9]{12})(?![0-9])/.exec(t);
  return any ? any[1] : null;
}

function findStatus(text: string): PaymentRead["status"] {
  if (/\b(failed|failure|declined|unsuccessful|reversed)\b/i.test(text)) return "failed";
  if (/\b(pending|processing|in progress)\b/i.test(text)) return "pending";
  if (/\b(success|successful|completed|paid|payment done|sent)\b/i.test(text)) return "success";
  return "unknown";
}

function findUpiIds(text: string): string[] {
  const ids = new Set<string>();
  for (const m of text.matchAll(/[a-z0-9._-]{2,}@[a-z][a-z0-9]{1,}/gi)) ids.add(m[0].toLowerCase());
  return [...ids];
}

export function readFromOcrText(raw: string): OcrRead {
  const text = raw.replace(/\r/g, "");
  const amount = findAmount(text);
  const utr = findUtr(text);
  const status = findStatus(text);
  const app = APPS.find(([re]) => re.test(text))?.[1] ?? null;
  const payeeUpis = findUpiIds(text);
  return { read: { amount, utr, status, app, payeeUpis }, confident: amount !== null && utr !== null && status === "success" };
}

/**
 * The OCR text as a finished payment read, or null when the vision model should look at the picture instead.
 * It is trusted only when everything agrees: a success status, a 12-digit UTR, the amount of the due or part of it, and a UPI id on
 * the screen that is the owner's. Anything less (a different amount, no UPI id, a masked id that is not the owner's) goes to the model.
 */
export function trustedOcrRead(text: string, ownerUpi: string | null, duePaise: number): PaymentRead | null {
  if (!ownerUpi) return null;
  const { read, confident } = readFromOcrText(text);
  if (!confident || read.amount === null || read.utr === null) return null;
  const paise = Math.round(read.amount * 100);
  if (paise < 100 || paise > duePaise) return null; // the whole due or part of it, never more
  const payee = read.payeeUpis.find((id) => samePayee(ownerUpi, id));
  if (!payee) return null;
  return { isPayment: true, status: "success", amount: read.amount, utr: read.utr, date: null, payeeUpi: payee, payeeName: null, payerName: null, app: read.app, signs: [], likelihood: 0 };
}
