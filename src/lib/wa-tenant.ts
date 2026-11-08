import "server-only";
import sharp from "sharp";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { rupees } from "./format";
import { parseDateInput, today } from "./dates";
import { phoneKey } from "./join";
import { findIssued, markPaid, settlesFor } from "./payamount-db";
import { closePendingClaims } from "./claims";
import { sendPaymentReceipt } from "./payment-receipt";
import { normalizeBill } from "./image-hash";
import { scanEnabled } from "./receipt-ai";
import { readPaymentScreenshot } from "./pay-ai";
import { judge, scanMetadata, type Judgement, type PaymentRead } from "./proof-check";
import { alertOwner } from "./wa-care";
import { fetchMedia, sendButtons, sendText } from "./whatsapp";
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

const tr = (c: Candidate) => makeT(asLang(c.language ?? c.owner.language));
const reasonText = (lang: string, reasons: string[]) => reasons.map((r) => makeT(asLang(lang))(`pfr_${r}` as Parameters<ReturnType<typeof makeT>>[0])).join(", ");

/**
 * Returns true when the message was dealt with. With `onlyIfPayment` (the sender is an owner or caretaker who also pays rent
 * as a tenant) a picture that is not a payment screenshot is left alone, so it can go on to the bill and care flows.
 */
export async function handleTenantInbound(m: Inbound, tenants: Candidate[], opts: { onlyIfPayment?: boolean; forceRent?: boolean } = {}): Promise<boolean> {
  const first = tenants[0];
  const t = tr(first);
  if (m.kind !== "image" && !(m.kind === "document" && m.mime?.startsWith("image/"))) {
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtHelp", { name: first.name.split(" ")[0], pg: first.owner.businessName ?? first.owner.name }));
    return true;
  }
  await step(m.id, "tenant screenshot");
  if (!scanEnabled()) {
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtOff"));
    return true;
  }
  const since = new Date(Date.now() - 86_400_000);
  if ((await db.paymentProof.count({ where: { tenantId: { in: tenants.map((x) => x.id) }, createdAt: { gte: since } } })) >= PER_DAY) { await sendText(m.from, t("wtLimit")); return true; }
  const media = m.mediaId ? await fetchMedia(m.mediaId) : null;
  if (!media || !media.mime.startsWith("image/")) {
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtFailed"));
    return true;
  }

  // The hidden marks live in the original file; reading and storing use the shrunk copy.
  const size = await sharp(media.bytes).metadata().catch(() => null);
  const meta = scanMetadata(media.bytes, size?.width ?? 0, size?.height ?? 0);
  const img = await normalizeBill(media.bytes);
  if (!img) {
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtFailed"));
    return true;
  }
  let read: PaymentRead;
  try {
    read = await readPaymentScreenshot(img.data.toString("base64"), img.mime);
  } catch {
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtFailed"));
    return true;
  }
  await step(m.id, read.isPayment ? `read ${read.amount}` : "not a payment");
  if (!read.isPayment || read.amount === null) {
    // A bill or a photo of work from an owner who also pays rent: not ours, hand it back.
    if (opts.onlyIfPayment) return false;
    await sendText(m.from, t("wtNotPayment"));
    return true;
  }

  // Who is it? Their number, and the exact amount: it was shown to one tenant only (rupees and paise together).
  const paidPaise = Math.round(read.amount * 100);
  const issued = await findIssued(first.ownerId, paidPaise, tenants.map((x) => x.id));
  const byAmount = issued ? tenants.find((x) => x.id === issued.tenantId) ?? null : null;
  // An owner or caretaker who is also a tenant sends a payment screen whose amount is not one we asked for: it may be rent paid
  // another way, or the PG paying a supplier. Ask once, with two buttons. The picture is fetched again from WhatsApp on the tap.
  if (opts.onlyIfPayment && !opts.forceRent && !byAmount && m.mediaId) {
    await sendButtons(m.from, t("wtAskKind"), [
      { id: `wrent_${m.mediaId}`, title: t("wtBtnRent") },
      { id: `wbill_${m.mediaId}`, title: t("wtBtnBill") },
    ]);
    return true;
  }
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
    await sendText(m.from, tt("wtReview"));
    await alertOwner(ownerId, ownerT("wtOwnerReview", { name: tenant.name, amt: rupees(rupeesPaid), why: reasonText(tenant.owner.language, j.reasons) }));
    return true;
  }

  await db.paymentProof.create({ data: proofBase });
  await sendText(m.from, tt("wtReject"));
  await alertOwner(ownerId, ownerT("wtOwnerReject", { name: tenant.name, amt: rupees(rupeesPaid), why: reasonText(tenant.owner.language, j.reasons) }));
  return true;
}
