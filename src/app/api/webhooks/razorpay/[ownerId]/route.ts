import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { reconciledNow } from "@/lib/reconcile";
import { closePendingClaims } from "@/lib/claims";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parsePaidEvent, verifySignature } from "@/lib/razorpay-utils";
import { decryptSecret } from "@/lib/secrets";
import { today } from "@/lib/dates";

/**
 * Razorpay calls this when a tenant pays a payment link. The owner puts this URL and a secret in their
 * own Razorpay dashboard. We only trust the call if the HMAC signature matches that owner's secret.
 */
export async function POST(req: Request, { params }: { params: Promise<{ ownerId: string }> }) {
  const { ownerId } = await params;
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "big" }, { status: 413 });

  const owner = await db.owner.findUnique({
    where: { id: ownerId },
    select: { id: true, razorpayEnabled: true, razorpayWebhookSecretEnc: true },
  });
  const secret = owner?.razorpayEnabled ? decryptSecret(owner.razorpayWebhookSecretEnc) : null;
  if (!owner || !secret) return NextResponse.json({ error: "not configured" }, { status: 404 });
  if (!verifySignature(raw, req.headers.get("x-razorpay-signature"), secret)) {
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const paid = parsePaidEvent(body);
  if (!paid) return NextResponse.json({ ok: true, ignored: true }); // other events: acknowledge, do nothing

  // The payment must be for one of THIS owner's tenants.
  const tenant = await db.tenant.findFirst({ where: { id: paid.tenantId, ownerId: owner.id }, select: { id: true } });
  if (!tenant) return NextResponse.json({ ok: true, ignored: true });
  // The charge it was for (each due has its own payment link); only if it really is this tenant's.
  const chargeId = paid.chargeId ? (await db.charge.findFirst({ where: { id: paid.chargeId, tenantId: tenant.id }, select: { id: true } }))?.id ?? null : null;

  try {
    const created = await db.payment.create({
      data: {
        tenantId: tenant.id,
        ...reconciledNow("gateway"),
        chargeId,
        amount: paid.amountRupees,
        paidOn: today(),
        method: paid.method,
        reference: paid.paymentId,
        note: "Razorpay",
        externalId: `rzp:${paid.paymentId}`,
      },
    });
    await closePendingClaims(tenant.id, created.id, "razorpay", chargeId ?? undefined);
    // The gateway has confirmed the money, so the receipt goes at once, whatever the owner's "auto receipts" setting says.
    await sendPaymentReceipt(created.id, { force: true });
  } catch (e) {
    // A replayed webhook hits the unique externalId: that is fine, it was already recorded.
    if ((e as { code?: string }).code !== "P2002") throw e;
  }
  return NextResponse.json({ ok: true });
}
