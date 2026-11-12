import "server-only";
import { db } from "./db";
import { summarizeLedger } from "./billing";
import { today } from "./dates";
import { KEEP, matchAmount } from "./payamount";

const DAY = 86_400_000;

export type IssuedAmount = { id: string; tenantId: string; label: string; baseRupees: number; amountPaise: number; offsetPaise: number; status: string; issuedAt: Date };

/**
 * The exact amount to show this tenant for what they owe now. The same amount is shown again as long as what they owe
 * has not changed; a new amount is made when it has (a part payment, a new charge). The register keeps every one.
 */
export async function issueAmount(_ownerId: string, _tenantId: string, _base: number, _label = "ALL"): Promise<IssuedAmount | null> {
  // Tenants now pay the plain, round amount that is owed: no paise "tag". Who paid is known from the tenant's number or the
  // tenant ID typed with the screenshot, and the payment is matched to the bank by its UTR. Old tagged amounts stay in the
  // register so that a screenshot of one of them still finds its tenant.
  return null;
}

export async function findIssued(ownerId: string, amountPaise: number, tenantIds?: string[]): Promise<IssuedAmount | null> {
  const rows = await db.payAmount.findMany({
    where: { ownerId, amountPaise, issuedAt: { gte: new Date(Date.now() - KEEP.openDays * DAY) }, ...(tenantIds ? { tenantId: { in: tenantIds } } : {}) },
  });
  return matchAmount(rows, amountPaise);
}

/** The tenant (any PG) an exact amount was shown to, when it was shown to one tenant only. Used when the sender's number says nothing. */
export async function findIssuedAny(amountPaise: number): Promise<IssuedAmount | null> {
  const rows = await db.payAmount.findMany({ where: { amountPaise, issuedAt: { gte: new Date(Date.now() - KEEP.openDays * DAY) } } });
  return matchAmount(rows, amountPaise);
}

/** What an amount that was paid settles, and the small difference to keep on the payment. Plain amounts settle themselves. */
export async function settlesFor(ownerId: string, tenantId: string, paidPaise: number): Promise<{ rupees: number; roundingPaise: number; rowId: string | null; label: string | null }> {
  const row = await db.payAmount.findFirst({ where: { ownerId, tenantId, amountPaise: paidPaise } });
  if (!row) return { rupees: Math.floor(paidPaise / 100), roundingPaise: paidPaise % 100, rowId: null, label: null };
  return { rupees: row.baseRupees, roundingPaise: paidPaise - row.baseRupees * 100, rowId: row.id, label: row.label };
}

export async function markPaid(rowId: string, paymentId: number): Promise<void> {
  await db.payAmount.update({ where: { id: rowId }, data: { status: "PAID", paymentId, paidAt: new Date() } });
}

/** After a payment: amounts for more than what is still owed can no longer be paid. Everything is closed once nothing is owed. */
export async function closeStaleAmounts(tenantId: string): Promise<void> {
  const t = await db.tenant.findUnique({ where: { id: tenantId }, select: { charges: { select: { amount: true, dueDate: true } }, payments: { select: { amount: true } } } });
  if (!t) return;
  const owed = summarizeLedger(t.charges, t.payments, today()).outstanding;
  await db.payAmount.updateMany({ where: { tenantId, status: "OPEN", baseRupees: { gt: owed } }, data: { status: "CLOSED" } });
}
