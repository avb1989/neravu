import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { emailBillingReceipt } from "@/lib/billing-receipt";
import { markInvoicePaid, refundInvoice } from "@/lib/neravu-billing";
import { rewardAndTell } from "@/lib/referral-notify";
import { parseBillingPaid, parseBillingRefund, verifySignature } from "@/lib/razorpay-utils";

/**
 * Razorpay calls this when an owner pays their Neravu bill (Neravu's own Razorpay account).
 * The URL and a secret are put in Neravu's Razorpay dashboard; the secret is NERAVU_RZP_WEBHOOK_SECRET in Vercel.
 */
export async function POST(req: Request) {
  const secret = process.env.NERAVU_RZP_WEBHOOK_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "not configured" }, { status: 404 });
  const raw = await req.text();
  if (raw.length > 100_000) return NextResponse.json({ error: "big" }, { status: 413 });
  if (!verifySignature(raw, req.headers.get("x-razorpay-signature"), secret)) return NextResponse.json({ error: "bad signature" }, { status: 400 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  // A refund: the paid time and any referral days it earned are taken back.
  const refund = parseBillingRefund(body);
  if (refund) {
    await refundInvoice(refund.paymentId, refund.amountRupees);
    return NextResponse.json({ ok: true });
  }
  const paid = parseBillingPaid(body);
  if (!paid) return NextResponse.json({ ok: true, ignored: true });
  // The amount paid must be what the invoice asked for.
  const inv = await db.billingInvoice.findUnique({ where: { id: paid.invoiceId }, select: { amount: true, ownerId: true } });
  if (!inv || inv.amount !== paid.amountRupees) return NextResponse.json({ ok: true, ignored: true });
  const r = await markInvoicePaid(paid.invoiceId, paid.paymentId, paid.method, paid.payer);
  // The receipt goes by email once, right after the payment is confirmed (a replayed webhook does not send it again).
  if (r === "paid") {
    await emailBillingReceipt(paid.invoiceId);
    // The first payment of someone who was brought by a friend gives that friend free months.
    await rewardAndTell(inv.ownerId, { invoiceId: paid.invoiceId });
  }
  return NextResponse.json({ ok: true });
}
