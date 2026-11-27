import "server-only";
import { db } from "@/lib/db";
import { billingState, coverFor, freeEnd, newReferralCode, referralDays, samePayer, REFERRAL_FULL_DAYS, type BillingState, type PayerId } from "@/lib/billing-rules";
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
export async function markInvoicePaid(invoiceId: string, paymentId: string, method: string, payer: PayerId = {}, now = new Date()): Promise<"paid" | "already" | "unknown"> {
  return db.$transaction(async (tx) => {
    const inv = await tx.billingInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv) return "unknown" as const;
    const claimed = await tx.billingInvoice.updateMany({ where: { id: inv.id, status: "PENDING" }, data: { status: "PAID", paymentId, method, paidAt: now, payerContact: payer.contact ?? null, payerEmail: payer.email?.toLowerCase() ?? null, payerVpa: payer.vpa?.toLowerCase() ?? null } });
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

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 24 * 3600_000);

export type RewardResult = { referrerId: string; days: number } | { blocked: string } | null;

/**
 * A friend's first payment to Neravu is confirmed: give whoever brought them free days. Guards, in order:
 * - only a PENDING referral, only once (a replay does nothing);
 * - the friend's payment must be real and not refunded (it is the confirmed invoice);
 * - the referrer's account must be approved and not blocked;
 * - the friend must not have paid with the referrer's own mobile, email or UPI ID (or any they used to pay Neravu): that is the same person
 *   paying for a second account, so it is BLOCKED and the admin sees why;
 * - the days are worth at most what the friend paid (see referralDays), and at most 300 days in all.
 * `manual` (the admin pressing "Give now") skips the payer check and the value limit, but never the 300-day limit or the once-only rule.
 */
export async function rewardReferral(friendId: string, opts: { invoiceId?: string; manual?: boolean; now?: Date } = {}): Promise<RewardResult> {
  const now = opts.now ?? new Date();
  return db.$transaction(async (tx) => {
    const ref = await tx.referral.findUnique({ where: { friendId } });
    if (!ref || (ref.status !== "PENDING" && !(opts.manual && ref.status === "BLOCKED"))) return null;
    const referrer = await tx.owner.findUnique({ where: { id: ref.referrerId }, select: { createdAt: true, freeUntil: true, paidUntil: true, approvalStatus: true, blockedAt: true, phone: true, email: true } });
    if (!referrer || referrer.approvalStatus !== "APPROVED" || referrer.blockedAt) return null;
    // The friend's first confirmed payment (the one just made, unless the admin is giving it by hand).
    const inv = await tx.billingInvoice.findFirst({ where: { ownerId: friendId, status: "PAID", ...(opts.invoiceId ? { id: opts.invoiceId } : {}) }, orderBy: { paidAt: "asc" } });
    if (!inv && !opts.manual) return null;
    if (inv && !opts.manual) {
      const theirs = await tx.billingInvoice.findMany({ where: { ownerId: ref.referrerId, status: "PAID" }, select: { payerContact: true, payerEmail: true, payerVpa: true } });
      const me: PayerId[] = [{ contact: referrer.phone, email: referrer.email }, ...theirs.map((x) => ({ contact: x.payerContact, email: x.payerEmail, vpa: x.payerVpa }))];
      const payer: PayerId = { contact: inv.payerContact, email: inv.payerEmail, vpa: inv.payerVpa };
      if (me.some((m) => samePayer(payer, m))) {
        await tx.referral.update({ where: { id: ref.id }, data: { status: "BLOCKED", blockedWhy: "Paid with the referrer's own mobile, email or UPI ID" } });
        return { blocked: "same payer" };
      }
    }
    const given = (await tx.referral.aggregate({ where: { referrerId: ref.referrerId, status: "REWARDED" }, _sum: { daysGiven: true } }))._sum.daysGiven ?? 0;
    let days: number;
    if (opts.manual) {
      days = Math.max(0, Math.min(REFERRAL_FULL_DAYS, 300 - given));
    } else {
      const [pgs, price] = await Promise.all([tx.property.count({ where: { ownerId: ref.referrerId } }), pricePerPgTx(tx)]);
      days = referralDays({ friendPaid: inv?.amount ?? 0, referrerMonthly: Math.max(1, pgs) * (price ?? 0), alreadyDays: given });
    }
    const claimed = await tx.referral.updateMany({ where: { id: ref.id, status: { in: ["PENDING", "BLOCKED"] } }, data: { status: "REWARDED", blockedWhy: null, daysGiven: days, rewardInvoiceId: inv?.id ?? null, rewardedAt: now } });
    if (!claimed.count) return null;
    if (days > 0) await tx.owner.update({ where: { id: ref.referrerId }, data: { freeUntil: addDays(freeEnd(referrer), days) } });
    return { referrerId: ref.referrerId, days };
  });
}

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];
async function pricePerPgTx(tx: Tx): Promise<number | null> {
  const r = await tx.appKey.findUnique({ where: { name: PRICE_KEY } });
  const n = r ? Number(r.value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Razorpay refunded an owner's Neravu payment in full: the invoice is marked REFUNDED, the friend's paid time is taken back, and if that payment
 * had earned someone free days, those days are taken back too (status REVOKED). A part refund is left for the admin to look at.
 */
export async function refundInvoice(paymentId: string, amountRupees: number, now = new Date()): Promise<"refunded" | "partial" | "unknown" | "already"> {
  return db.$transaction(async (tx) => {
    const inv = await tx.billingInvoice.findUnique({ where: { paymentId } });
    if (!inv) return "unknown" as const;
    if (inv.status === "REFUNDED") return "already" as const;
    if (amountRupees < inv.amount) return "partial" as const;
    await tx.billingInvoice.update({ where: { id: inv.id }, data: { status: "REFUNDED" } });
    const owner = await tx.owner.findUnique({ where: { id: inv.ownerId }, select: { paidUntil: true } });
    // Take the paid months back only if nothing was paid after this one (otherwise the admin sorts it out).
    if (owner?.paidUntil && inv.coverTo && inv.coverFrom && owner.paidUntil.getTime() === inv.coverTo.getTime()) {
      await tx.owner.update({ where: { id: inv.ownerId }, data: { paidUntil: inv.coverFrom } });
    }
    const ref = await tx.referral.findFirst({ where: { rewardInvoiceId: inv.id, status: "REWARDED" } });
    if (ref) {
      await tx.referral.update({ where: { id: ref.id }, data: { status: "REVOKED", revokedAt: now } });
      if (ref.daysGiven > 0) {
        const r = await tx.owner.findUnique({ where: { id: ref.referrerId }, select: { createdAt: true, freeUntil: true, paidUntil: true } });
        if (r) await tx.owner.update({ where: { id: ref.referrerId }, data: { freeUntil: addDays(freeEnd(r), -ref.daysGiven) } });
      }
    }
    return "refunded" as const;
  });
}

/** The admin takes a reward back (it was not honest): the days are removed and the referral is marked REVOKED. */
export async function revokeReferral(friendId: string, now = new Date()): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const ref = await tx.referral.findUnique({ where: { friendId } });
    if (!ref || ref.status !== "REWARDED") return false;
    await tx.referral.update({ where: { id: ref.id }, data: { status: "REVOKED", revokedAt: now } });
    if (ref.daysGiven > 0) {
      const r = await tx.owner.findUnique({ where: { id: ref.referrerId }, select: { createdAt: true, freeUntil: true, paidUntil: true } });
      if (r) await tx.owner.update({ where: { id: ref.referrerId }, data: { freeUntil: addDays(freeEnd(r), -ref.daysGiven) } });
    }
    return true;
  });
}

/** Is this owner's PG view-only (more than 7 days past the end of what is paid or free, and a price is set)? */
export async function isLocked(owner: { createdAt: Date; freeUntil: Date | null; paidUntil: Date | null }, now = new Date()): Promise<boolean> {
  return billingState(owner, now, (await pricePerPg()) !== null) === "LOCKED";
}
