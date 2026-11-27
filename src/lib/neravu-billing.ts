import "server-only";
import { db } from "@/lib/db";
import { addMonths, billingState, coverFor, freeEnd, newReferralCode, referralReward, type BillingState } from "@/lib/billing-rules";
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

/** The owner's own referral code; made the first time it is asked for. */
export async function ensureReferralCode(ownerId: string): Promise<string> {
  const o = await db.owner.findUniqueOrThrow({ where: { id: ownerId }, select: { referralCode: true } });
  if (o.referralCode) return o.referralCode;
  for (let i = 0; i < 8; i++) {
    const code = newReferralCode();
    try {
      const r = await db.owner.updateMany({ where: { id: ownerId, referralCode: null }, data: { referralCode: code } });
      if (!r.count) return (await db.owner.findUniqueOrThrow({ where: { id: ownerId }, select: { referralCode: true } })).referralCode!;
      return code;
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e; // that code is taken: try another
    }
  }
  throw new Error("Could not make a referral code");
}

/**
 * A friend's first payment is confirmed: give whoever brought them free months (once, up to the cap). Returns who was rewarded and how many months,
 * or null if there was nobody to reward. Safe to call again: only a PENDING referral can be rewarded.
 */
export async function rewardReferral(friendId: string, now = new Date()): Promise<{ referrerId: string; months: number } | null> {
  return db.$transaction(async (tx) => {
    const ref = await tx.referral.findUnique({ where: { friendId } });
    if (!ref || ref.status !== "PENDING") return null;
    const given = (await tx.referral.aggregate({ where: { referrerId: ref.referrerId, status: "REWARDED" }, _sum: { monthsGiven: true } }))._sum.monthsGiven ?? 0;
    const months = referralReward(given);
    const claimed = await tx.referral.updateMany({ where: { id: ref.id, status: "PENDING" }, data: { status: "REWARDED", monthsGiven: months, rewardedAt: now } });
    if (!claimed.count) return null;
    if (months > 0) {
      const o = await tx.owner.findUniqueOrThrow({ where: { id: ref.referrerId }, select: { createdAt: true, freeUntil: true, paidUntil: true } });
      await tx.owner.update({ where: { id: ref.referrerId }, data: { freeUntil: addMonths(freeEnd(o), months) } });
    }
    return { referrerId: ref.referrerId, months };
  });
}
