"use server";

import { openChargesOfTenant } from "@/lib/charge-pay-db";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { tooMany } from "@/lib/throttle";
import { getT } from "@/lib/i18n/server";
import { appOrigin } from "@/lib/url";
import { createPaymentLink } from "@/lib/razorpay";
import { createPaymentLink as createCashfreeLink } from "@/lib/cashfree";
import { cleanUtr } from "@/lib/claims";
import { decryptSecret } from "@/lib/secrets";
import type { FormState } from "@/components/action-form";

/**
 * Public: a tenant taps "I've paid" on their My PG page (Option A). This is only a note for the owner:
 * it never changes what they owe. The owner checks their own UPI app and taps OK, which records it.
 */
export async function claimPayment(token: string, chargeId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  if (!/^[a-f0-9]{32}$/.test(token)) return { error: tr("errBadLink") };
  if (await tooMany("claim", 10, 60 * 60 * 1000)) return { error: tr("tryAgainLater") };
  const t = await db.tenant.findUnique({
    where: { payToken: token },
    select: { id: true, ownerId: true, owner: { select: { payConfirm: true, paymentMode: true } } },
  });
  if (!t) return { error: tr("errBadLink") };
  // With bank-email confirmation (Option C) payments show up by themselves: there is nothing to claim.
  if (t.owner.payConfirm === "BANK" || t.owner.paymentMode === "NONE") return { error: tr("errBadLink") };
  // Each claim is for one charge, with its own reference.
  const charge = (await openChargesOfTenant(t.id, { sync: { ownerId: t.ownerId } })).find((c) => c.id === chargeId);
  if (!charge) return { ok: tr("payNothingPendingOk"), at: Date.now() };
  const utr = cleanUtr(String(fd.get("utr") ?? ""));
  const pending = await db.paymentClaim.findFirst({ where: { tenantId: t.id, chargeId: charge.id, status: "PENDING" } });
  if (pending) {
    await db.paymentClaim.update({ where: { id: pending.id }, data: { utr: utr ?? pending.utr, amount: charge.open } });
  } else {
    await db.paymentClaim.create({ data: { ownerId: t.ownerId, tenantId: t.id, chargeId: charge.id, amount: charge.open, utr } });
  }
  await db.tenant.update({ where: { id: t.id }, data: { payClaimedAt: new Date() } });
  revalidatePath("/", "layout");
  return { ok: tr("payClaimedOk"), at: Date.now() };
}

/** Public: a tenant taps "Pay online". Creates a payment link on the OWNER's own Razorpay or Cashfree account. */
export async function startOnlinePayment(token: string, chargeId: string): Promise<{ url?: string; error?: string }> {
  const { t } = await getT();
  if (!/^[a-f0-9]{32}$/.test(token)) return { error: t("payRzpError") };
  if (await tooMany("rzp-pay", 10, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  const tenant = await db.tenant.findUnique({
    where: { payToken: token },
    select: {
      id: true,
      ownerId: true,
      name: true,
      phone: true,
      owner: { select: { paymentMode: true, razorpayEnabled: true, razorpayKeyId: true, razorpayKeySecretEnc: true, cashfreeEnabled: true, cashfreeAppId: true, cashfreeSecretEnc: true, cashfreeEnv: true, businessName: true } },
    },
  });
  const o = tenant?.owner;
  const useCf = o?.paymentMode === "CASHFREE" && o.cashfreeEnabled && !!o.cashfreeAppId;
  const useRzp = o?.paymentMode === "RAZORPAY" && o.razorpayEnabled && !!o.razorpayKeyId;
  if (!tenant || !o || (!useCf && !useRzp)) return { error: t("payRzpError") };
  const keySecret = decryptSecret(useCf ? o.cashfreeSecretEnc : o.razorpayKeySecretEnc);
  if (!keySecret) return { error: t("payRzpError") };

  const charge = (await openChargesOfTenant(tenant.id, { sync: { ownerId: tenant.ownerId } })).find((c) => c.id === chargeId);
  if (!charge) return { error: t("payNothingPending", { pg: o.businessName ?? "" }) };
  try {
    if (useCf) {
      const { url } = await createCashfreeLink(
        { appId: o.cashfreeAppId!, secret: keySecret, env: o.cashfreeEnv === "PROD" ? "PROD" : "TEST" },
        {
          amountRupees: charge.open,
          tenantId: tenant.id,
          chargeId: charge.id,
          name: tenant.name,
          phone: tenant.phone,
          description: `${charge.ref} – ${tenant.name}`,
          returnUrl: `${await appOrigin()}/pay/${token}?online=1`,
          notifyUrl: `${await appOrigin()}/api/webhooks/cashfree/${tenant.ownerId}`,
        },
      );
      return { url };
    }
    const { url } = await createPaymentLink(
      { keyId: o.razorpayKeyId!, keySecret },
      {
        amountRupees: charge.open,
        tenantId: tenant.id,
        chargeId: charge.id,
        name: tenant.name,
        phone: tenant.phone,
        description: `${charge.ref} – ${tenant.name}`,
        callbackUrl: `${await appOrigin()}/pay/${token}?online=1`,
      },
    );
    return { url };
  } catch {
    return { error: t("payRzpError") };
  }
}
