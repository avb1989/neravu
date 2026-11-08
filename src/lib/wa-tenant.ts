import "server-only";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { rupees } from "./format";
import { parseDateInput, today } from "./dates";
import { phoneKey } from "./join";
import { findIssuedAny, markPaid, settlesFor } from "./payamount-db";
import { closePendingClaims } from "./claims";
import { sendPaymentReceipt } from "./payment-receipt";
import { normalizeBill } from "./image-hash";
import { scanEnabled } from "./receipt-ai";
import { readPaymentScreenshot } from "./pay-ai";
import { judge, scanMetadata, type Judgement, type PaymentRead } from "./proof-check";
import { alertOwner } from "./wa-care";
import { fetchMedia, sendText } from "./whatsapp";
import { step } from "./wa-sender";
import type { Inbound } from "./wa-inbound";

/**
 * A tenant sends their payment screenshot to the PG's WhatsApp number. This month's paise code in the amount
 * (7000.09) says who it is, the screenshot is read and checked, and the payment is recorded by itself when
 * everything agrees. Doubtful ones wait for the owner with the reasons; clearly fake ones are not recorded.
 */

const PER_DAY = 8;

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

  // The hidden marks live in the original file; reading and storing use the shrunk copy.
  const size = await sharp(media.bytes).metadata().catch(() => null);
  const meta = scanMetadata(media.bytes, size?.width ?? 0, size?.height ?? 0);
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

  // Who is it? Their number, and the exact amount: it was shown to one tenant only (rupees and paise together).
  const paidPaise = Math.round(read.amount * 100);
  // Any number may pay: the exact amount says who it is, even from a friend's phone. Failing that, a number that is one tenant's.
  const issued = await findIssuedAny(paidPaise);
  const byAmount = issued ? tenants.find((x) => x.id === issued.tenantId) ?? (await candidateById(issued.tenantId)) : null;
  const tenant = byAmount ?? (tenants.length === 1 ? tenants[0] : null);
  if (!tenant) { await sendText(m.from, t("wtWho")); return true; }
  const codeOk = !!byAmount;
  const lang = tenant.language ?? tenant.owner.language;
  const tt = makeT(asLang(lang));
  const ownerT = makeT(asLang(tenant.owner.language));
  const ownerId = tenant.ownerId;

  // Seen before? The same picture, or the same transaction id, never pays twice.
  const utr = read.utr;
  const [sameImage, usedUtr, bank] = await Promise.all([
    db.paymentProof.findFirst({ where: { ownerId, sha256: img.sha256, verdict: { not: "REJECT" } }, select: { id: true } }),
    utr
      ? Promise.all([
          db.payment.findFirst({ where: { reference: utr, tenant: { ownerId } }, select: { id: true } }),
          db.paymentClaim.findFirst({ where: { ownerId, utr, status: { not: "REJECTED" } }, select: { id: true } }),
          db.paymentProof.findFirst({ where: { ownerId, utr, verdict: { not: "REJECT" } }, select: { id: true } }),
          db.bankCredit.findFirst({ where: { ownerId, utr, status: "MATCHED" }, select: { id: true } }),
        ]).then((r) => r.some(Boolean))
      : Promise.resolve(false),
    db.bankCredit.findFirst({
      where: { ownerId, status: "UNMATCHED", OR: [...(utr ? [{ utr }] : []), { amountPaise: Math.round(read.amount * 100), createdAt: { gte: new Date(Date.now() - 3 * 86_400_000) } }] },
      select: { id: true },
    }),
  ]);
  const j: Judgement = judge({ meta, read, ownerUpi: tenant.owner.upiId, today: today(), duplicateImage: !!sameImage, duplicateUtr: usedUtr, bankSeen: !!bank, codeOk });
  await step(m.id, `${j.verdict} ${j.score}`);

  // A tagged amount settles what it was asked for (7998.52 against 8,000); the small difference stays on the payment.
  const settles = await settlesFor(tenant.ownerId, tenant.id, paidPaise);
  const rupeesPaid = settles.rupees;
  const proofBase = { ownerId, tenantId: tenant.id, mime: img.mime, data: Uint8Array.from(img.data), sha256: img.sha256, phash: img.phash, utr, amountPaise: Math.round(read.amount * 100), verdict: j.verdict, score: j.score, reasons: j.reasons, bankChecked: !!bank };
  const name = tenant.name.split(" ")[0];

  if (j.verdict === "PASS") {
    try {
      const pay = await db.payment.create({
        data: {
          tenantId: tenant.id,
          amount: rupeesPaid,
          roundingPaise: settles.roundingPaise,
          paidOn: (read.date && parseDateInput(read.date)) || today(),
          method: "UPI",
          reference: utr,
          note: `Screenshot sent on WhatsApp${settles.label && settles.label !== "ALL" ? ` (for ${settles.label})` : ""}`,
          externalId: utr ? `wa:${tenant.ownerId}:${utr}` : null,
          screenshot: { create: proofBase },
        },
      });
      if (settles.rowId) await markPaid(settles.rowId, pay.id);
      if (bank) await db.bankCredit.update({ where: { id: bank.id }, data: { status: "MATCHED", tenantId: tenant.id, paymentId: pay.id } });
      await closePendingClaims(tenant.id, pay.id, "WhatsApp screenshot");
      await sendPaymentReceipt(pay.id);
      // The owner's pages (dues, tenant statement, Today) must show it at once, like a payment entered by hand.
      revalidatePath("/", "layout");
      { await sendText(m.from, tt("wtGot", { amt: rupees(rupeesPaid), name })); return true; }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") { await sendText(m.from, tt("wtDup")); return true; }
      throw e;
    }
  }

  if (j.verdict === "REVIEW") {
    const claim = await db.paymentClaim.create({ data: { ownerId, tenantId: tenant.id, amount: Math.floor(paidPaise / 100), paise: paidPaise % 100, utr } });
    await db.tenant.update({ where: { id: tenant.id }, data: { payClaimedAt: new Date() } });
    await db.paymentProof.create({ data: { ...proofBase, claimId: claim.id } });
    revalidatePath("/", "layout");
    await sendText(m.from, tt("wtReview"));
    await alertOwner(ownerId, ownerT("wtOwnerReview", { name: tenant.name, amt: rupees(rupeesPaid), why: reasonText(tenant.owner.language, j.reasons) }));
    return true;
  }

  await db.paymentProof.create({ data: proofBase });
  await sendText(m.from, tt("wtReject"));
  await alertOwner(ownerId, ownerT("wtOwnerReject", { name: tenant.name, amt: rupees(rupeesPaid), why: reasonText(tenant.owner.language, j.reasons) }));
  return true;
}
