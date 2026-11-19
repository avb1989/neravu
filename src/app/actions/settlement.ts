"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor, requireOwner } from "@/lib/auth";
import { finishIfSettled, settlementFor } from "@/lib/refund";
import { today } from "@/lib/dates";
import { int, optStr, str } from "@/lib/forms";
import { fmtDate, rupees } from "@/lib/format";
import { tellTenant } from "@/lib/tell-tenant";
import { DEDUCTION_REASONS, deductionDescription, type DeductionReason } from "@/lib/settlement";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import type { FormState } from "@/components/action-form";
import { inFlow } from "@/lib/wa-flow-context";

/** Take a deduction (damage, cleaning, short notice…) from the deposit. It becomes a charge on the tenant's account. */
export async function addDeduction(tenantId: string, _: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const { t } = await getT();
  const tenant = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id } });
  if (!tenant) return { error: t("errTenantNotFound") };
  const reason = str(fd, "reason") as DeductionReason;
  if (!DEDUCTION_REASONS.includes(reason)) return { error: t("errDeduction") };
  const amount = int(fd, "amount");
  if (!amount || amount <= 0 || amount > 10_000_000) return { error: t("errDeduction") };
  await db.charge.create({
    data: {
      tenantId,
      type: "DEDUCTION",
      period: null,
      description: deductionDescription(reason, t(`ded_${reason}` as MsgKey), optStr(fd, "note")?.slice(0, 120) ?? null),
      amount,
      dueDate: today(),
    },
  });
  await finishIfSettled(owner.id, tenantId);
  revalidatePath("/", "layout");
  return { ok: t("setDeductionAdded", { amt: rupees(amount) }), at: Date.now() };
}

const MAX_PROOF_BASE64 = 3_500_000;

/**
 * The deposit refund was paid back. The amount is worked out here, not taken from the page, and a screenshot
 * (or, for cash, a photo) of the payment is required. The owner or a caretaker can do this; it is recorded who did.
 */
export async function payRefund(tenantId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  const s = await settlementFor(owner.id, tenantId);
  if (!s) return { error: t("errTenantNotFound") };
  if (s.refund <= 0) return { error: t("errNoRefund") };
  const how = ["CASH", "UPI", "BANK"].includes(str(fd, "how")) ? str(fd, "how") : "CASH";
  const raw = str(fd, "proof");
  if (!raw) return { error: t("setProofNeeded") };
  if (raw.length > MAX_PROOF_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(raw)) return { error: t("scanBadImage") };
  const bytes = Buffer.from(raw, "base64");
  // JPEG (what the browser makes after shrinking) or PNG: anything else is not a picture of a payment.
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? "image/jpeg" : bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : null;
  if (!mime) return { error: t("scanBadImage") };
  await db.payment.create({
    data: {
      tenantId,
      amount: -s.refund,
      paidOn: today(),
      method: "REFUND",
      reference: how,
      note: "Deposit refund (move-out settlement)",
      recordedByStaffId: staff?.id ?? null,
      recordedByName: staff?.name ?? null,
      refundProof: { create: { mime, data: Uint8Array.from(bytes) } },
    },
  });
  await db.tenantRequest.updateMany({ where: { tenantId, kind: "DEPOSIT", status: "PENDING" }, data: { status: "DONE" } });
  // Tell the tenant their deposit is on its way back.
  const refunded = s.refund;
  const told = await inFlow("refund-paid", () => tellTenant(owner.id, tenantId, (tt, c) => tt("ttRefund", { amt: rupees(refunded), date: fmtDate(today()), pg: c.pg, url: c.url })));
  await finishIfSettled(owner.id, tenantId);
  revalidatePath("/", "layout");
  return { ok: t(told ? "setRefundDoneTold" : "setRefundDone", { amt: rupees(s.refund) }), at: Date.now() };
}
