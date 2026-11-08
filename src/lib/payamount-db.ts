import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { summarizeLedger } from "./billing";
import { periodKey, today } from "./dates";
import { KEEP, matchAmount, pickOffset } from "./payamount";

const DAY = 86_400_000;

export type IssuedAmount = { id: string; tenantId: string; label: string; baseRupees: number; amountPaise: number; offsetPaise: number; status: string; issuedAt: Date };

/**
 * The exact amount to show this tenant for what they owe now. The same amount is shown again as long as what they owe
 * has not changed; a new amount is made when it has (a part payment, a new charge). The register keeps every one.
 */
export async function issueAmount(ownerId: string, tenantId: string, base: number, label = "ALL"): Promise<IssuedAmount | null> {
  if (base < 2) return null;
  const existing = await db.payAmount.findFirst({ where: { tenantId, baseRupees: base, label, status: "OPEN" }, orderBy: { issuedAt: "desc" } });
  if (existing) return existing;
  const now = Date.now();
  const around = { gte: base * 100 - 160, lte: base * 100 + 160 };
  for (let attempt = 0; attempt < 5; attempt++) {
    const [open, recent, mine] = await Promise.all([
      db.payAmount.findMany({ where: { ownerId, status: "OPEN", issuedAt: { gte: new Date(now - KEEP.openDays * DAY) }, amountPaise: around }, select: { amountPaise: true } }),
      db.payAmount.findMany({ where: { ownerId, issuedAt: { gte: new Date(now - KEEP.recentDays * DAY) }, amountPaise: around }, select: { amountPaise: true } }),
      db.payAmount.findMany({ where: { tenantId, issuedAt: { gte: new Date(now - KEEP.ownYears * 365 * DAY) }, amountPaise: around }, select: { amountPaise: true } }),
    ]);
    const set = (rows: { amountPaise: number }[]) => new Set(rows.map((r) => r.amountPaise));
    const d = pickOffset(base, { open: set(open), recent: set(recent), mine: set(mine) });
    if (d === null) return null;
    try {
      return await db.payAmount.create({ data: { ownerId, tenantId, period: periodKey(today()), baseRupees: base, label, amountPaise: base * 100 + d, offsetPaise: d } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // taken in the meantime: choose again
      throw e;
    }
  }
  return null;
}

/** Whose is this exact amount? Looks at what was issued in the last ~13 months, optionally only for some tenants. */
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
