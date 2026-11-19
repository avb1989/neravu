import "server-only";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { rupees } from "./format";
import { parseDateInput, today } from "./dates";
import { phoneKey } from "./join";
import { parseChargeRef } from "./ids";
import { findIssuedAny } from "./payamount-db";
import { openChargesOfTenant } from "./charge-pay-db";
import { closePendingClaims } from "./claims";
import { normalizeBill } from "./image-hash";
import { scanEnabled } from "./receipt-ai";
import { readPaymentScreenshot } from "./pay-ai";
import type { PaymentRead } from "./proof-check";
import { fetchMedia, sendText as sendRaw } from "./whatsapp";
import { step } from "./wa-sender";
import type { Inbound } from "./wa-inbound";
import { inFlow } from "./wa-flow-context";

/**
 * A tenant sends their payment screenshot to the PG's WhatsApp number. This month's paise code in the amount
 * (7000.09) says who it is, the screenshot is read and checked, and the payment is recorded by itself when
 * everything agrees. Doubtful ones wait for the owner with the reasons; clearly fake ones are not recorded.
 */

const PER_DAY = 8;

/** Reply to a tenant, and say in the log when WhatsApp refused it (a test number only reaches the numbers on its allowed list). */
async function sendText(to: string, text: string) {
  const r = await sendRaw(to, text);
  if (!r.ok) console.error(`Reply to ...${to.slice(-4)} was not delivered: ${r.detail}`);
  return r;
}

type Candidate = Awaited<ReturnType<typeof candidatesFor>>[number];

async function candidatesFor(key: string) {
  const rows = await db.tenant.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE"] }, phone: { contains: key.slice(-6) } },
    select: { id: true, name: true, phone: true, language: true, ownerId: true, owner: { select: { name: true, businessName: true, language: true, upiId: true } } },
  });
  return rows.filter((t) => phoneKey(t.phone) === key);
}

/** Tenants staying who use this WhatsApp number (usually one). */
export async function tenantsByPhone(from: string): Promise<Candidate[]> {
  const key = phoneKey(from);
  return key.length >= 10 ? candidatesFor(key) : [];
}

/** A tenant by id, in the shape the flow needs. */
async function candidateById(id: string): Promise<Candidate | null> {
  return db.tenant.findUnique({
    where: { id },
    select: { id: true, name: true, phone: true, language: true, ownerId: true, owner: { select: { name: true, businessName: true, language: true, upiId: true } } },
  });
}


/** Someone paying from another phone types the tenant's ID (N43-P40-T302) or mobile number with the screenshot. */
async function tenantFromCaption(caption: string | undefined): Promise<Candidate | null> {
  if (!caption) return null;
  const sel = { id: true, name: true, phone: true, language: true, ownerId: true, owner: { select: { name: true, businessName: true, language: true, upiId: true } } } as const;
  // The ID is owner number, property number and the tenant's own number (never reused): look the tenant up by those, so an
  // ID typed with or without zeros, with an N or the old O, still finds the same person.
  const id = /[NO]\s?0*(\d{1,6})\s?-?\s?P\s?0*(\d{1,6})\s?-?\s?T\s?0*(\d{1,9})/i.exec(caption);
  if (id) {
    const t = await db.tenant.findFirst({ where: { tenantNo: Number(id[3]), owner: { ownerNo: Number(id[1]) }, status: { in: ["ACTIVE", "NOTICE"] } }, select: sel });
    if (t) return t;
  }
  const digits = caption.replace(/[\s-]/g, "").match(/(?:\+?91)?([6-9]\d{9})/);
  if (digits) {
    const rows = await candidatesFor(phoneKey(digits[1]));
    if (rows.length === 1) return rows[0];
  }
  return null;
}

// Strangers' numbers are not tied to a tenant, so each number gets a few reads a day (kept in memory; a restart resets it).
const strangerReads = new Map<string, { day: string; n: number }>();
function strangerOk(from: string): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const e = strangerReads.get(from);
  if (!e || e.day !== day) { strangerReads.set(from, { day, n: 1 }); return true; }
  e.n += 1;
  return e.n <= PER_DAY;
}

const tr = (c: Candidate) => makeT(asLang(c.language ?? c.owner.language));
const reasonText = (lang: string, reasons: string[]) => reasons.map((r) => makeT(asLang(lang))(`pfr_${r}` as Parameters<ReturnType<typeof makeT>>[0])).join(", ");

/**
 * Returns true when the message was dealt with.
 */
export async function handleTenantInbound(m: Inbound, tenants: Candidate[]): Promise<boolean> {
  return inFlow("reply-tenant", async () => {
  const first: Candidate | undefined = tenants[0];
  const t = first ? tr(first) : makeT("en");
  if (m.kind !== "image" && !(m.kind === "document" && m.mime?.startsWith("image/"))) {
    await sendText(m.from, t("wtHelp", { name: first?.name.split(" ")[0] ?? "", pg: first ? first.owner.businessName ?? first.owner.name : "the PG" }));
    return true;
  }
  await step(m.id, "tenant screenshot");
  if (!scanEnabled()) {
    await sendText(m.from, t("wtOff"));
    return true;
  }
  const since = new Date(Date.now() - 86_400_000);
  const overLimit = tenants.length
    ? (await db.paymentProof.count({ where: { tenantId: { in: tenants.map((x) => x.id) }, createdAt: { gte: since } } })) >= PER_DAY
    : !strangerOk(m.from);
  if (overLimit) { await sendText(m.from, t("wtLimit")); return true; }
  const media = m.mediaId ? await fetchMedia(m.mediaId) : null;
  if (!media || !media.mime.startsWith("image/")) {
    await sendText(m.from, t("wtFailed"));
    return true;
  }

  const img = await normalizeBill(media.bytes);
  if (!img) {
    await sendText(m.from, t("wtFailed"));
    return true;
  }
  let read: PaymentRead;
  try {
    read = await readPaymentScreenshot(img.data.toString("base64"), img.mime);
  } catch {
    await sendText(m.from, t("wtFailed"));
    return true;
  }
  await step(m.id, read.isPayment ? `read ${read.amount}` : `not a payment (${read.status}, amount ${read.amount})`);
  console.log(`Payment screenshot read: payment=${read.isPayment} status=${read.status} amount=${read.amount} utr=${read.utr ? "yes" : "no"} app=${read.app ?? "?"} likelihood=${read.likelihood}`);
  if (read.isPayment && read.amount === null) {
    // It is a payment screen but the amount could not be read: a person has to look.
    await sendText(m.from, t("wtWho"));
    return true;
  }
  if (!read.isPayment || read.amount === null) {
    // A bill or a photo of work from an owner who also pays rent: not ours, hand it back.
    await sendText(m.from, t("wtNotPayment"));
    return true;
  }

  // No transaction id on the screenshot: it cannot be compared with the bank statement later, so ask for the right one.
  if (!read.utr || !/^[A-Za-z0-9]{8,24}$/.test(read.utr)) {
    await sendText(m.from, t("wtNoUtr"));
    return true;
  }

  // Who is it? The tenant ID or mobile number typed with the screenshot; otherwise the sender's own number (when it is one tenant's).
  // An old tagged amount (from before round amounts) still finds its tenant.
  const paidPaise = Math.round(read.amount * 100);
  const byCaption = await tenantFromCaption(m.caption);
  const issued = byCaption ? null : await findIssuedAny(paidPaise);
  const byAmount = issued ? tenants.find((x) => x.id === issued.tenantId) ?? (await candidateById(issued.tenantId)) : null;
  const tenant = byCaption ?? byAmount ?? (tenants.length === 1 ? tenants[0] : null);
  if (!tenant) { await sendText(m.from, t("wtWhoId")); return true; }
  const lang = tenant.language ?? tenant.owner.language;
  const tt = makeT(asLang(lang));
  const ownerId = tenant.ownerId;

  // No checking of the picture: what the tenant sends is recorded. The only guard is double-counting: the same picture or the same
  // transaction id never pays twice. The owner compares the list with the bank statement later (Payments → Bank check).
  const utr = read.utr;
  const [sameImage, usedUtr] = await Promise.all([
    db.paymentProof.findFirst({ where: { ownerId, sha256: img.sha256 }, select: { id: true } }),
    utr ? db.payment.findFirst({ where: { reference: utr, tenant: { ownerId } }, select: { id: true } }) : Promise.resolve(null),
  ]);
  if (sameImage || usedUtr) { await sendText(m.from, tt("wtDup")); return true; }

  // Which due is it for? Every due has its own reference and is paid on its own: the reference typed with the screenshot,
  // else the only open due, else the one due with exactly this amount.
  const dues = await openChargesOfTenant(tenant.id, { sync: { ownerId } });
  if (dues.length === 0) { await sendText(m.from, tt("wtNothingDue")); return true; }
  const rupeesPaid = Math.floor(paidPaise / 100);
  const wanted = m.caption ? parseChargeRef(m.caption) : null;
  let due = wanted ? dues.find((c) => c.chargeNo === wanted) : undefined;
  if (!due && dues.length === 1) due = dues[0];
  if (!due) {
    const same = dues.filter((c) => c.open === rupeesPaid);
    if (same.length === 1) due = same[0];
  }
  if (!due) { await sendText(m.from, tt("wtWhichDue", { list: dues.map((c) => `${c.ref} (${rupees(c.open)})`).join(", ") })); return true; }
  if (rupeesPaid > due.open) { await sendText(m.from, tt("wtMoreThanDue", { ref: due.ref, amt: rupees(due.open) })); return true; }
  const proof = { ownerId, tenantId: tenant.id, mime: img.mime, data: Uint8Array.from(img.data), sha256: img.sha256, phash: img.phash, utr, amountPaise: paidPaise, verdict: "PASS", score: 0, reasons: [] as string[], bankChecked: false };
  const name = tenant.name.split(" ")[0];
  // The date on the screenshot, unless it is in the future or very old.
  const shown = read.date ? parseDateInput(read.date) : null;
  const day = today();
  const paidOn = shown && shown <= day && day.getTime() - shown.getTime() < 45 * 86_400_000 ? shown : day;

  try {
    const pay = await db.payment.create({
      data: {
        tenantId: tenant.id,
        chargeId: due.id,
        amount: rupeesPaid,
        roundingPaise: paidPaise - rupeesPaid * 100,
        forLabel: due.ref,
        paidOn,
        method: "UPI",
        reference: utr,
        note: `Screenshot sent on WhatsApp (for ${due.ref})`,
        externalId: utr ? `wa:${tenant.ownerId}:${utr}` : null,
        screenshot: { create: proof },
      },
    });
    await closePendingClaims(tenant.id, pay.id, "WhatsApp screenshot", due.id);
    // The tenant is told at once. The receipt goes after the owner has compared the list with the bank statement (Payments → Bank check).
    await sendText(m.from, tt("wtGot", { amt: rupees(rupeesPaid), name }));
    // The owner's pages (dues, tenant statement, Payments) must show it at once, like a payment entered by hand.
    revalidatePath("/", "layout");
    return true;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") { await sendText(m.from, tt("wtDup")); return true; }
    throw e;
  }
  });
}
