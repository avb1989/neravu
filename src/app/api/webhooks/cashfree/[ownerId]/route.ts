import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { reconciledNow } from "@/lib/reconcile";
import { closePendingClaims } from "@/lib/claims";
import { parsePaidLink, verifySignature } from "@/lib/cashfree-utils";
import { decryptSecret } from "@/lib/secrets";
import { today } from "@/lib/dates";

/**
 * Cashfree calls this when a tenant pays a payment link. The owner puts this URL in their own Cashfree dashboard
 * (Developers → Webhooks). We only trust the call if the signature matches that owner's Secret Key.
 */
export async function POST(req: Request, { params }: { params: Promise<{ ownerId: string }> }) {
  const { ownerId } = await params;
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "big" }, { status: 413 });

  const owner = await db.owner.findUnique({ where: { id: ownerId }, select: { id: true, cashfreeEnabled: true, cashfreeSecretEnc: true } });
  const secret = owner?.cashfreeEnabled ? decryptSecret(owner.cashfreeSecretEnc) : null;
  if (!owner || !secret) return NextResponse.json({ error: "not configured" }, { status: 404 });
  if (!verifySignature(raw, req.headers.get("x-webhook-timestamp"), req.headers.get("x-webhook-signature"), secret)) {
    console.error(`Cashfree webhook for owner ...${ownerId.slice(-4)}: bad signature`);
    return NextResponse.json({ error: "bad signature" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const paid = parsePaidLink(body);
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
        roundingPaise: paid.amountPaise - paid.amountRupees * 100,
        paidOn: today(),
        method: "OTHER",
        reference: paid.linkId,
        note: "Cashfree",
        externalId: `cf:${paid.linkId}`,
      },
    });
    await closePendingClaims(tenant.id, created.id, "cashfree", chargeId ?? undefined);
    // The gateway has confirmed the money, so the receipt goes at once, whatever the owner's "auto receipts" setting says.
    await sendPaymentReceipt(created.id, { force: true });
  } catch (e) {
    // A replayed webhook hits the unique externalId: that is fine, it was already recorded.
    if ((e as { code?: string }).code !== "P2002") throw e;
  }
  return NextResponse.json({ ok: true });
}
