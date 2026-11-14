"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { rupees } from "@/lib/format";
import { parseDateInput, today } from "@/lib/dates";
import { tooMany } from "@/lib/throttle";
import { openChargesOfTenant } from "@/lib/charge-pay-db";
import { closePendingClaims } from "@/lib/claims";
import { normalizeBill } from "@/lib/image-hash";
import { scanEnabled } from "@/lib/receipt-ai";
import { readPaymentScreenshot } from "@/lib/pay-ai";
import { samePayee, type PaymentRead } from "@/lib/proof-check";
import type { FormState } from "@/components/action-form";

const PER_DAY = 8;
const MAX_BYTES = 4_000_000;

/**
 * Public (the secret My PG link is the key): a tenant uploads the screenshot of a payment on one due's own box. The due is the one the
 * box belongs to, so nothing has to be guessed. The picture is read; it must be a payment of exactly that amount with a transaction
 * id, and must not have been used before. Then the payment is recorded at once and the dues drop. The owner's bank check later
 * confirms the money really arrived (and adds the amount back if it did not).
 */
export async function uploadPaymentScreenshot(token: string, chargeId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  if (!/^[a-f0-9]{32}$/.test(token)) return { error: t("errBadLink") };
  const tenant = await db.tenant.findUnique({ where: { payToken: token }, select: { id: true, ownerId: true, name: true, status: true, owner: { select: { upiId: true } } } });
  if (!tenant || tenant.status === "MOVED_OUT") return { error: t("errBadLink") };
  if (await tooMany("pay-shot", 60, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  if (!scanEnabled()) return { error: t("wtOff") };
  const since = new Date(Date.now() - 86_400_000);
  if ((await db.paymentProof.count({ where: { tenantId: tenant.id, createdAt: { gte: since } } })) >= PER_DAY) return { error: t("wtLimit") };

  const file = fd.get("screenshot");
  if (!(file instanceof File) || file.size === 0) return { error: t("pxPick") };
  if (file.size > MAX_BYTES) return { error: t("pxBig") };
  const img = await normalizeBill(Buffer.from(await file.arrayBuffer()));
  if (!img) return { error: t("wtFailed") };

  const due = (await openChargesOfTenant(tenant.id, { sync: { ownerId: tenant.ownerId } })).find((c) => c.id === chargeId);
  if (!due) return { error: t("wtNothingDue") };

  let read: PaymentRead;
  try {
    read = await readPaymentScreenshot(img.data.toString("base64"), img.mime);
  } catch {
    return { error: t("wtFailed") };
  }
  if (!read.isPayment) return { error: t("wtNotPayment") };
  if (read.amount === null) return { error: t("pxNoAmount") };
  // Paid to somebody else (a friend, another PG): not this PG's money. Only judged when the screenshot shows a full UPI ID.
  const upi = tenant.owner.upiId;
  if (upi && read.payeeUpi && read.payeeUpi.includes("@") && !samePayee(upi, read.payeeUpi)) return { error: t("pxWrongPayee", { shown: read.payeeUpi, upi }) };
  if (!read.utr || !/^[A-Za-z0-9]{8,24}$/.test(read.utr)) return { error: t("wtNoUtr") };
  const paidPaise = Math.round(read.amount * 100);
  // Every due is paid in full and on its own: the amount on the screenshot must be exactly this due.
  if (paidPaise !== due.open * 100) return { error: t("pxWrongAmount", { shown: rupees(read.amount), amt: rupees(due.open) }) };

  const utr = read.utr;
  const [sameImage, usedUtr] = await Promise.all([
    db.paymentProof.findFirst({ where: { ownerId: tenant.ownerId, sha256: img.sha256 }, select: { id: true } }),
    db.payment.findFirst({ where: { reference: utr, tenant: { ownerId: tenant.ownerId } }, select: { id: true } }),
  ]);
  if (sameImage || usedUtr) return { error: t("wtDup") };

  // The date on the screenshot, unless it is in the future or very old.
  const shown = read.date ? parseDateInput(read.date) : null;
  const day = today();
  const paidOn = shown && shown <= day && day.getTime() - shown.getTime() < 45 * 86_400_000 ? shown : day;
  const proof = { ownerId: tenant.ownerId, tenantId: tenant.id, mime: img.mime, data: Uint8Array.from(img.data), sha256: img.sha256, phash: img.phash, utr, amountPaise: paidPaise, verdict: "PASS", score: 0, reasons: [] as string[], bankChecked: false };
  try {
    const pay = await db.payment.create({
      data: {
        tenantId: tenant.id,
        chargeId: due.id,
        amount: due.open,
        roundingPaise: 0,
        forLabel: due.ref,
        paidOn,
        method: "UPI",
        reference: utr,
        note: `Screenshot uploaded on My PG (for ${due.ref})`,
        // The bank check looks for payments by this prefix, so screenshots from My PG and from WhatsApp are checked the same way.
        externalId: `wa:${tenant.ownerId}:${utr}`,
        screenshot: { create: proof },
      },
    });
    await closePendingClaims(tenant.id, pay.id, "My PG screenshot", due.id);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: t("wtDup") };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: t("pxOk", { amt: rupees(due.open), utr, ref: due.ref }), at: Date.now() };
}
