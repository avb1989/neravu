import { pickChargeFor } from "./charge-pay-db";
import { findIssued, markPaid, settlesFor } from "./payamount-db";
import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { readCreditAlert, readGmailForwarding } from "./bank-alert";
import { checkEmail, isGenuineBankEmail, isGoogleEmail } from "./bank-email";
import { closePendingClaims } from "./claims";
import { reconciledNow } from "./reconcile";
import { today } from "./dates";
import { sendPaymentReceipt } from "./payment-receipt";
import { paymentByUtr } from "./utr";

export type InboxResult =
  | "no-owner" | "off" | "forwarding-saved" | "not-genuine" | "not-a-credit" | "other-account" | "duplicate" | "matched" | "unmatched";

const extraDomains = () => (process.env.BANK_EMAIL_DOMAINS ?? "").split(",").map((d) => d.trim()).filter(Boolean);

/** The owner whose inbox this address is: the address contains their secret inbox code. */
export async function ownerForAddress(to: string) {
  const code = /([a-z0-9]{20,40})@/i.exec(to.trim().toLowerCase())?.[1];
  if (!code) return null;
  return db.owner.findUnique({ where: { bankInbox: code }, select: { id: true, payConfirm: true, bankLast4: true } });
}

/** One forwarded email. Records a payment only for a genuine, matched bank credit to the owner's account. */
export async function handleBankEmail(raw: string, to: string): Promise<{ result: InboxResult; paymentId?: number }> {
  const owner = await ownerForAddress(to);
  if (!owner) return { result: "no-owner" };
  return handleBankEmailFor(owner, raw);
}

/**
 * Same checks for an email the owner uploaded themselves (a .eml downloaded from Gmail). The bank's
 * signature survives the download, so this is exactly as strict as automatic forwarding.
 */
export async function handleBankEmailFor(
  owner: { id: string; payConfirm: string; bankLast4: string | null },
  raw: string,
): Promise<{ result: InboxResult; paymentId?: number }> {
  const mail = await checkEmail(raw);

  const forwarding = readGmailForwarding(mail.subject, mail.text);
  if (forwarding && isGoogleEmail(mail)) {
    await db.owner.update({ where: { id: owner.id }, data: { bankForwardNote: forwarding.slice(0, 500) } });
    return { result: "forwarding-saved" };
  }
  if (owner.payConfirm !== "BANK") return { result: "off" };
  if (!isGenuineBankEmail(mail, extraDomains())) return { result: "not-genuine" };
  const alert = readCreditAlert(`${mail.subject} ${mail.text}`);
  if (!alert) return { result: "not-a-credit" };
  // Alerts for an account other than the one the owner gave are not rent.
  if (owner.bankLast4 && alert.last4 && alert.last4 !== owner.bankLast4) return { result: "other-account" };

  let credit;
  try {
    credit = await db.bankCredit.create({
      data: { ownerId: owner.id, amountPaise: alert.amountPaise, utr: alert.utr, payer: alert.payer, bank: mail.signedBy, status: "UNMATCHED", msgHash: mail.hash },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { result: "duplicate" };
    throw e;
  }

  // The tenant already told us about this payment (screenshot, or typed in with its UTR): the bank email confirms that one.
  const known = await confirmKnownUtr(credit.id);
  if (known) return { result: "matched", paymentId: known };
  // Auto-record only when the account is confirmed (last 4 digits match) and exactly one tenant has this paise tag.
  const accountOk = !!owner.bankLast4 && alert.last4 === owner.bankLast4;
  // The exact amount (rupees and paise) belongs to one tenant: that is how it is matched, with no phone number needed.
  const issued = accountOk ? await findIssued(owner.id, alert.amountPaise) : null;
  if (!issued) return { result: "unmatched" };
  const paymentId = await recordBankCredit(credit.id, issued.tenantId, "bank email");
  return paymentId ? { result: "matched", paymentId } : { result: "duplicate" };
}

/**
 * A bank credit whose UTR is already on a payment never becomes a second payment: it confirms that payment
 * instead (when the bank got at least the amount recorded) and the receipt goes. Returns that payment, or null
 * when no payment has this UTR.
 */
export async function confirmKnownUtr(creditId: string): Promise<number | null> {
  const c = await db.bankCredit.findUnique({ where: { id: creditId } });
  if (!c || c.status !== "UNMATCHED") return null;
  const p = await paymentByUtr(c.ownerId, c.utr);
  if (!p) return null;
  const enough = c.amountPaise >= p.amount * 100 + p.roundingPaise;
  const confirmNow = enough && !p.reconciledAt;
  await db.$transaction([
    db.bankCredit.update({ where: { id: c.id }, data: { status: "MATCHED", tenantId: p.tenantId, paymentId: p.id } }),
    ...(confirmNow ? [db.payment.update({ where: { id: p.id }, data: reconciledNow("bank alert") })] : []),
  ]);
  if (confirmNow) await sendPaymentReceipt(p.id);
  return p.id;
}

/** Turn a bank credit into a payment for a tenant (automatically, or when the owner picks the tenant). */
export async function recordBankCredit(creditId: string, tenantId: string, by: string): Promise<number | null> {
  // Already a payment with this UTR (whoever's it is): confirm that one, never add a second.
  const known = await confirmKnownUtr(creditId);
  if (known) return known;
  const c = await db.bankCredit.findUnique({ where: { id: creditId } });
  if (!c || c.status !== "UNMATCHED") return null;
  // A tagged amount (7998.52 against 8,000) settles what it was asked for; the small difference is kept on the payment.
  const settles = await settlesFor(c.ownerId, tenantId, c.amountPaise);
  const rupees = settles.rupees;
  const due = await pickChargeFor(tenantId, rupees, c.ownerId);
  let paymentId: number;
  try {
    const p = await db.payment.create({
      data: {
        tenantId,
        chargeId: due?.id ?? null,
        amount: rupees,
        paidOn: today(c.createdAt),
        method: "UPI",
        reference: c.utr,
        ...reconciledNow("bank alert"),
        roundingPaise: settles.roundingPaise,
        note: `Confirmed by ${c.bank ?? "bank"} alert`,
        // One payment per bank transaction, even if the alert arrives twice.
        externalId: `bank:${c.utr ?? c.msgHash}`,
      },
    });
    paymentId = p.id;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      await db.bankCredit.update({ where: { id: c.id }, data: { status: "IGNORED" } });
      return null;
    }
    throw e;
  }
  if (settles.rowId) await markPaid(settles.rowId, paymentId);
  await db.bankCredit.update({ where: { id: c.id }, data: { status: "MATCHED", tenantId, paymentId } });
  await closePendingClaims(tenantId, paymentId, by, due?.id);
  await sendPaymentReceipt(paymentId);
  return paymentId;
}
