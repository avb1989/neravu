"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { today } from "@/lib/dates";
import { rupees } from "@/lib/format";
import { closePendingClaims } from "@/lib/claims";
import { pickChargeFor } from "@/lib/charge-pay-db";
import { reconciledNow } from "@/lib/reconcile";
import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { getT } from "@/lib/i18n/server";
import { paymentByUtr } from "@/lib/utr";

/** The owner saw the money in their UPI app and taps OK: this records the payment and sends the receipt. */
export async function confirmClaim(id: string): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("finance.edit");
  const { t } = await getT();
  const c = await db.paymentClaim.findFirst({ where: { id, ownerId: owner.id, status: "PENDING" }, include: { tenant: { select: { name: true } } } });
  if (!c) return { error: t("claimGone") };
  // One UTR is one bank transaction: never record it twice.
  const used = c.utr ? await paymentByUtr(owner.id, c.utr) : null;
  if (used) return { error: t("errUtrUsed", { utr: c.utr!, name: used.tenant.name, id: String(used.id) }) };
  // A claim is for one charge. If it was made before charges were paid one by one, find the charge it fits.
  let chargeId = c.chargeId;
  if (chargeId && !(await db.charge.findFirst({ where: { id: chargeId, tenantId: c.tenantId }, select: { id: true } }))) chargeId = null;
  if (!chargeId) chargeId = (await pickChargeFor(c.tenantId, c.amount, owner.id))?.id ?? null;
  const payment = await db.payment.create({
    data: {
      tenantId: c.tenantId,
      chargeId,
      amount: c.amount,
      roundingPaise: c.paise,
      paidOn: today(c.createdAt),
      method: "UPI",
      reference: c.utr,
      note: "Tenant paid by UPI, checked by owner",
      // The owner saw the money in their own UPI app and tapped OK: that is the check.
      ...reconciledNow("owner confirmed"),
    },
  });
  // The screenshot the tenant sent belongs to this payment now.
  await db.paymentProof.updateMany({ where: { claimId: id, paymentId: null }, data: { paymentId: payment.id } });
  await closePendingClaims(c.tenantId, payment.id, "owner", chargeId ?? undefined);
  await sendPaymentReceipt(payment.id);
  revalidatePath("/", "layout");
  return { ok: t("claimConfirmed", { amt: rupees(c.amount), name: c.tenant.name.split(" ")[0] }) };
}

/** The owner did not find the money: the tenant's page goes back to "please pay". */
export async function rejectClaim(id: string): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("finance.edit");
  const { t } = await getT();
  const c = await db.paymentClaim.findFirst({ where: { id, ownerId: owner.id, status: "PENDING" } });
  if (!c) return { error: t("claimGone") };
  await db.paymentClaim.update({ where: { id }, data: { status: "REJECTED", resolvedBy: "owner", resolvedAt: new Date() } });
  await db.tenant.update({ where: { id: c.tenantId }, data: { payClaimedAt: null } });
  revalidatePath("/", "layout");
  return { ok: t("claimRejected") };
}
