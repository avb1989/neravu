import "server-only";
import { db } from "@/lib/db";
import { billingState, coverFor, type BillingState } from "@/lib/billing-rules";
import { neravuRazorpay } from "@/lib/razorpay";

const PRICE_KEY = "billing-price-per-pg";

/** Rupees per PG per month that Neravu charges, set by the admin. Null until set: nobody is charged before that. */
export async function pricePerPg(): Promise<number | null> {
  const r = await db.appKey.findUnique({ where: { name: PRICE_KEY } });
  const n = r ? Number(r.value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function setPricePerPg(n: number): Promise<void> {
  await db.appKey.upsert({ where: { name: PRICE_KEY }, create: { name: PRICE_KEY, value: String(n) }, update: { value: String(n) } });
}

/** Can we take money? (The Razorpay keys are in place.) */
export const billingPayable = (): boolean => !!neravuRazorpay();

export async function billingOf(ownerId: string, now = new Date()): Promise<{ state: BillingState; price: number | null; pgCount: number; owner: { createdAt: Date; freeUntil: Date | null; paidUntil: Date | null } }> {
  const [owner, price, pgCount] = await Promise.all([
    db.owner.findUniqueOrThrow({ where: { id: ownerId }, select: { createdAt: true, freeUntil: true, paidUntil: true } }),
    pricePerPg(),
    db.property.count({ where: { ownerId } }),
  ]);
  return { state: billingState(owner, now, price !== null), price, pgCount, owner };
}

/** Razorpay said the invoice was paid. Moves the owner's paid-until forward and numbers the receipt, exactly once, however many times the webhook is replayed. */
export async function markInvoicePaid(invoiceId: string, paymentId: string, method: string, now = new Date()): Promise<"paid" | "already" | "unknown"> {
  return db.$transaction(async (tx) => {
    const inv = await tx.billingInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv) return "unknown" as const;
    const claimed = await tx.billingInvoice.updateMany({ where: { id: inv.id, status: "PENDING" }, data: { status: "PAID", paymentId, method, paidAt: now } });
    if (!claimed.count) return "already" as const;
    const owner = await tx.owner.findUniqueOrThrow({ where: { id: inv.ownerId }, select: { createdAt: true, freeUntil: true, paidUntil: true } });
    const cover = coverFor(owner, inv.months, now);
    const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('"BillingReceiptNo"') AS n`;
    await tx.billingInvoice.update({ where: { id: inv.id }, data: { receiptNo: Number(n), coverFrom: cover.from, coverTo: cover.to } });
    await tx.owner.update({ where: { id: inv.ownerId }, data: { paidUntil: cover.to } });
    return "paid" as const;
  });
}
