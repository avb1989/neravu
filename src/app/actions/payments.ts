"use server";

import { tellCash } from "@/lib/money-alerts";
import { revalidatePath } from "next/cache";
import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { closePendingClaims } from "@/lib/claims";
import { reconcilePayments, reconciledNow } from "@/lib/reconcile";
import { db } from "@/lib/db";
import { requireActor, requireOwner } from "@/lib/auth";
import { parseDateInput, today } from "@/lib/dates";
import { int, optStr, str } from "@/lib/forms";
import { PAYMENT_METHODS, fmtDate, rupees } from "@/lib/format";
import { tellTenant } from "@/lib/tell-tenant";
import { openChargesOfTenant, tenantChargeStates } from "@/lib/charge-pay-db";
import { getT } from "@/lib/i18n/server";
import type { FormState } from "@/components/action-form";

import { paymentByUtr } from "@/lib/utr";
import { inFlow } from "@/lib/wa-flow-context";

export async function recordPayment(_: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const { owner, staff } = await requireActor();
  // A payment settles exactly one charge (rent, deposit, electricity...), each with its own reference.
  const chargeId = str(fd, "chargeId");
  const charge = chargeId ? await db.charge.findFirst({ where: { id: chargeId, tenant: { ownerId: owner.id } }, select: { id: true, tenantId: true, tenant: { select: { name: true } } } }) : null;
  if (!charge) return { error: tr("errChooseCharge") };
  const tenantId = charge.tenantId;
  const amount = int(fd, "amount");
  if (!amount || amount <= 0) return { error: tr("errAmountReceived") };
  const states = await tenantChargeStates(tenantId, { sync: { ownerId: owner.id } });
  const open = states.find((c) => c.id === charge.id)?.open ?? 0;
  if (amount > open) return { error: tr("errMoreThanDue", { amt: rupees(open) }) };
  const method = str(fd, "method");
  if (!PAYMENT_METHODS.includes(method as never)) return { error: tr("errPickMethod") };
  const paidOn = parseDateInput(str(fd, "paidOn")) ?? today();
  if (paidOn > today()) return { error: tr("errFutureDate") };
  // One UTR is one bank transaction: it can only ever be recorded once.
  const reference = optStr(fd, "reference");
  const used = reference ? await paymentByUtr(owner.id, reference) : null;
  if (used) return { error: tr("errUtrUsed", { utr: reference!, name: used.tenant.name, id: String(used.id) }) };
  const created = await db.payment.create({
    data: {
      tenantId,
      chargeId: charge.id,
      amount,
      paidOn,
      method,
      reference,
      note: optStr(fd, "note"),
      recordedByStaffId: staff?.id ?? null,
      recordedByName: staff?.name ?? null,
      // The owner's own cash is confirmed as they take it; anything else waits to be reconciled.
      ...(method === "CASH" && !staff ? reconciledNow("owner") : {}),
    },
  });
  // A recorded payment resolves any "I've paid" claim for that charge.
  await closePendingClaims(tenantId, created.id, staff ? `caretaker ${staff.name}` : "owner", charge.id);
  await sendPaymentReceipt(created.id);
  if (staff && method === "CASH") await tellCash(owner.id, staff.id, staff.name, amount, charge.tenant.name);
  revalidatePath("/", "layout");
  return { ok: tr("paidRecorded", { amt: rupees(amount), name: charge.tenant.name }), at: Date.now() };
}

export async function deletePayment(id: number, _: FormState): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireOwner();
  const p = await db.payment.findFirst({ where: { id, tenant: { ownerId: owner.id } } });
  if (!p) return { error: tr("errPaymentNotFound") };
  await db.payment.delete({ where: { id } });
  revalidatePath("/", "layout");
  return { ok: tr("paymentDeleted"), at: Date.now() };
}

/** One tap: record everything the tenant owes as received today (cash or UPI), one payment for each charge. */
export async function collectFull(tenantId: string, method: string): Promise<{ error?: string; ok?: string }> {
  const { t: tr } = await getT();
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  if (method !== "CASH" && method !== "UPI") return { error: tr("errInvalidMethod") };
  const tenant = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id }, select: { id: true, name: true } });
  if (!tenant) return { error: tr("errTenantNotFound") };
  const open = await openChargesOfTenant(tenantId, { sync: { ownerId: owner.id } });
  if (open.length === 0) return { error: tr("errNothingPending") };
  let total = 0;
  for (const c of open) {
    const created = await db.payment.create({
      data: { tenantId, chargeId: c.id, amount: c.open, paidOn: today(), method, recordedByStaffId: staff?.id ?? null, recordedByName: staff?.name ?? null, ...(method === "CASH" && !staff ? reconciledNow("owner") : {}) },
    });
    total += c.open;
    await sendPaymentReceipt(created.id);
    await closePendingClaims(tenantId, created.id, staff ? `caretaker ${staff.name}` : "owner", c.id);
  }
  if (staff && method === "CASH") await tellCash(owner.id, staff.id, staff.name, total, tenant.name);
  revalidatePath("/", "layout");
  return { ok: t("paidRecorded", { amt: rupees(total), name: tenant.name }) };
}

/** Try the WhatsApp receipt again (owner or caretaker), e.g. after the template was approved in Meta. */
export async function resendReceipt(paymentId: number): Promise<{ ok?: string; error?: string }> {
  const { owner } = await requireActor();
  const { t } = await getT();
  const p = await db.payment.findFirst({ where: { id: paymentId, tenant: { ownerId: owner.id }, amount: { gt: 0 } }, select: { id: true, receiptAt: true } });
  if (!p) return { error: t("receiptResendFail", { why: "-" }) };
  // One try a minute is plenty and keeps a stuck button from hammering Meta.
  if (p.receiptAt && Date.now() - p.receiptAt.getTime() < 60_000) return { error: t("tryAgainLater") };
  const r = await sendPaymentReceipt(p.id);
  revalidatePath(`/payments/${p.id}/receipt`);
  revalidatePath("/tenants", "layout");
  if (!r) return { error: t("receiptResendOff") };
  return r.ok ? { ok: t("receiptSentOk") } : { error: t("receiptResendFail", { why: r.status }) };
}

/** The owner has checked the money themselves (their bank app, their UPI app): reconcile it and send the receipt. */
export async function reconcilePayment(id: number): Promise<{ ok?: string; error?: string }> {
  const owner = await requireOwner();
  const { t } = await getT();
  const p = await db.payment.findFirst({ where: { id, amount: { gt: 0 }, tenant: { ownerId: owner.id } }, select: { id: true, reconciledAt: true } });
  if (!p) return { error: t("errPaymentNotFound") };
  if (p.reconciledAt) return { ok: t("reconciledAlready") };
  await reconcilePayments([p.id], "owner confirmed");
  revalidatePath("/", "layout");
  return { ok: t("reconciledOk") };
}

/**
 * The owner did not find this money in their bank or UPI app (a tenant's screenshot, or a UPI payment someone noted down):
 * the payment is taken off, so the amount is back on the tenant's dues, and no receipt goes out. The screenshot is kept,
 * marked rejected, so the same picture cannot be sent again. Only payments still waiting to be confirmed.
 */
export async function rejectPayment(id: number): Promise<{ ok?: string; error?: string }> {
  const owner = await requireOwner();
  const { t } = await getT();
  const p = await db.payment.findFirst({
    where: { id, amount: { gt: 0 }, tenant: { ownerId: owner.id } },
    select: { id: true, reconciledAt: true, amount: true, reference: true, paidOn: true, tenantId: true, tenant: { select: { name: true } } },
  });
  if (!p) return { error: t("errPaymentNotFound") };
  if (p.reconciledAt) return { error: t("rejectAlreadyConfirmed") };
  await db.$transaction([
    db.paymentProof.updateMany({ where: { paymentId: p.id }, data: { paymentId: null, verdict: "REJECT" } }),
    db.payment.delete({ where: { id: p.id } }),
  ]);
  // The money was not found: the tenant is told, with the manager's number to talk to.
  const told = await inFlow("not-received", () => tellTenant(owner.id, p.tenantId, (tt, c) => tt("ttNotReceived", { amt: rupees(p.amount), utr: p.reference ?? "-", date: fmtDate(p.paidOn), pg: c.pg, url: c.url, phone: c.phone })));
  revalidatePath("/", "layout");
  return { ok: t(told ? "paymentRejectedTold" : "paymentRejectedNotTold", { amt: rupees(p.amount), name: p.tenant.name.split(" ")[0] }) };
}
