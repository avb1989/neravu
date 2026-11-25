import type { Prisma } from "@/generated/prisma/client";
import { parseChargeRef, parseCode } from "./ids";

type W = Prisma.PaymentWhereInput;
const has = (v: string) => ({ contains: v, mode: "insensitive" as const });
const is = (v: string) => ({ equals: v, mode: "insensitive" as const });

const MONTHS: Record<string, string> = {
  jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03", apr: "04", april: "04", may: "05", jun: "06", june: "06",
  jul: "07", july: "07", aug: "08", august: "08", sep: "09", sept: "09", september: "09", oct: "10", october: "10", nov: "11", november: "11", dec: "12", december: "12",
};
const TYPES: Record<string, string> = { rent: "RENT", deposit: "DEPOSIT", electricity: "ELECTRICITY", current: "ELECTRICITY", maintenance: "MAINTENANCE", other: "OTHER" };
const MAX_INT = 2_147_483_647;
const METHODS = ["CASH", "UPI", "BANK", "CARD", "OTHER"];

/**
 * Typed text as the search should read it: phone keyboards turn "-" into a longer dash (– — − ‑) and people use _ . : # between a code and its
 * number, so the dashes become a plain "-" ("NVP–50", "N12–P34–T123"), a payment, tenant or charge code followed by _ . : # becomes "NVP-50", "R-317", and
 * a payment or tenant code gets one clean form. Amounts, dates, emails and UTRs are left alone.
 */
export function normaliseQuery(q: string): string {
  return q
    .normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, "-")
    .replace(/\b(NV[PT]|[RDEMC])[_.:#]+(?=\d)/gi, "$1-")
    .replace(/\b(NV[PT])[\s-]*#?0*(\d{1,9})\b/gi, (_, k: string, n: string) => `${k.toUpperCase()}-${n}`)
    .replace(/(^|\s)#(\d{1,9})\b/g, "$1$2");
}

/** Words that go with the number after them ("NVP 45", "R 540"): joined so the pair is read as one code. */
function tokens(q: string): string[] {
  const raw = q.replace(/[₹]/g, " ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i];
    if (/^(NVP|NVT|[RDEMC])-?$/i.test(w) && /^\d{1,9}$/.test(raw[i + 1] ?? "")) {
      out.push(`${w.replace(/-$/, "")}-${raw[i + 1]}`);
      i++;
    } else out.push(w);
  }
  // A country code typed before a phone number ("+91 98220 11130") is not a word to look for.
  const words = out.length > 1 ? out.filter((w) => !/^\+91$/.test(w)) : out;
  return words.slice(0, 8);
}

const dayRange = (y: number, m: number, d: number) => {
  const start = new Date(Date.UTC(y, m - 1, d));
  if (start.getUTCMonth() !== m - 1) return null;
  return { gte: start, lt: new Date(Date.UTC(y, m - 1, d + 1)) };
};

/** Everything one typed word can mean when looking for a payment. A payment matches the word if it matches any of these. */
export function wordMatches(w: string): W[] {
  const or: W[] = [
    // The tenant: name, phone, email, ID, property, room
    { tenant: { name: has(w) } },
    { tenant: { email: has(w) } },
    { tenant: { code: has(w) } },
    { tenant: { property: { name: has(w) } } },
    { tenant: { bed: { room: { number: is(w) } } } },
    { tenant: { id: w } },
    // The payment: UTR or transaction id, what it was for, a note, who recorded it, what the screenshot said
    { reference: has(w) },
    { externalId: has(w) },
    { forLabel: has(w) },
    { note: has(w) },
    { recordedByName: has(w) },
    { screenshot: { is: { utr: has(w) } } },
    // The charge it settles: description
    { charge: { is: { description: has(w) } } },
  ];

  const digits = w.replace(/[^\d]/g, "");
  const lower = w.toLowerCase();

  // A tenant's ID however it is written (N12-P34-T123, NVT-123), or its parts (T123, P34)
  const code = parseCode(w);
  if (code?.kind === "tenant") or.push({ tenant: { tenantNo: code.n } });
  if (code?.kind === "payment") or.push({ id: code.n });
  const part = /^([TP])-?(\d{1,9})$/i.exec(w);
  if (part) or.push(part[1].toUpperCase() === "T" ? { tenant: { tenantNo: Number(part[2]) } } : { tenant: { property: { propertyNo: Number(part[2]) } } });

  // The charge's reference (R-540, D-12, E-7)
  const chargeNo = parseChargeRef(w);
  if (chargeNo && /^[RDEMC]-?\d/i.test(w)) or.push({ charge: { is: { chargeNo } } });

  // Words: what the payment was for, the way it was paid, a refund, a month
  if (TYPES[lower]) or.push({ charge: { is: { type: TYPES[lower] } } });
  if (METHODS.includes(w.toUpperCase())) or.push({ method: w.toUpperCase() });
  if (/^(refund|refunds)$/.test(lower)) or.push({ amount: { lt: 0 } });
  if (MONTHS[lower]) {
    or.push({ charge: { is: { period: { endsWith: `-${MONTHS[lower]}` } } } });
    or.push({ forLabel: { endsWith: `-${MONTHS[lower]}` } });
  }
  if (/^\d{4}-\d{2}$/.test(w)) {
    or.push({ charge: { is: { period: w } } });
    or.push({ forLabel: w });
  }

  // A date: 25/11/2026, 25-11-2026 or 2026-11-25
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(w);
  const ymd = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w);
  const day = dmy ? dayRange(Number(dmy[3]), Number(dmy[2]), Number(dmy[1])) : ymd ? dayRange(Number(ymd[1]), Number(ymd[2]), Number(ymd[3])) : null;
  if (day) or.push({ paidOn: day });

  // Numbers: a rupee amount (7,500), an exact amount with paise (7998.52), a payment number, a tenant number, a phone number
  const money = /^\d[\d,]*(\.\d{1,2})?$/.test(w) ? Number(w.replace(/,/g, "")) : null;
  if (money !== null && Number.isFinite(money)) {
    // The database holds these as 32-bit numbers: a longer one (a phone number) would be an error, so it only goes to the fields that can hold it.
    if (Number.isInteger(money)) {
      if (money <= MAX_INT / 100) or.push({ amount: money }, { amount: -money }, { bankAmountPaise: money * 100 });
      if (money > 0 && money <= MAX_INT) or.push({ id: money }, { tenant: { tenantNo: money } });
    } else if (money <= MAX_INT / 100) {
      // 7998.52 is 799852 paise. A payment of 8,000 rupees paid as 7998.52 is stored as 8,000 with -148 paise of rounding, so look at
      // the rupees around it, and at what the bank received.
      const paise = Math.round(money * 100);
      for (let rupees = Math.floor(money) - 1; rupees <= Math.ceil(money) + 2; rupees++) or.push({ amount: rupees, roundingPaise: paise - rupees * 100 });
      or.push({ bankAmountPaise: paise });
    }
  }
  if (digits.length >= 3 && /^[+\d][\d\s-]*$/.test(w)) or.push({ tenant: { phone: { contains: digits.slice(-10) } } });
  if (digits.length >= 3 && digits !== w) or.push({ reference: has(digits) });
  return or;
}

/**
 * The search box on Payments. Type any of: a tenant's name, phone, email or ID (N12-P34-T123), a property, a room, a payment number (NVP-123),
 * a UTR or any part of one, a charge reference (R-540), what it was for (rent, electricity, a month name, 2026-11), the way it was paid (UPI, cash),
 * an amount (7,500 or 7998.52), a date, or a note. Several words narrow it down: every word has to match something.
 */
export function paymentSearchWhere(q: string): W | null {
  const words = tokens(normaliseQuery(q).trim());
  if (!words.length) return null;
  return { AND: words.map((w) => ({ OR: wordMatches(w) })) };
}
