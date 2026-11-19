import "server-only";
import { db } from "./db";
import { duePeriods, summarizeLedger } from "./billing";
import { today } from "./dates";
import { syncRentCharges } from "./ledger";
import { settle } from "./settlement";

/** The move-out settlement for one tenant: what the deposit covers, what is owed, what goes back. */
export async function settlementFor(ownerId: string, tenantId: string) {
  await syncRentCharges(ownerId, tenantId);
  const t = await db.tenant.findFirst({
    where: { id: tenantId, ownerId },
    include: { charges: { select: { amount: true, dueDate: true } }, payments: { select: { amount: true } } },
  });
  if (!t) return null;
  const s = summarizeLedger(t.charges, t.payments, today());
  const refunded = t.payments.reduce((n, p) => n + Math.max(0, -p.amount), 0);
  return { tenant: t, ...settle({ deposit: t.deposit, outstanding: s.outstanding, advance: s.advance, refunded }) };
}

/** Nothing to pay either way: no refund left to give and nothing left to collect. */
export const isNil = (s: { refund: number; owes: number }) => s.refund === 0 && s.owes === 0;

/**
 * When a leaving tenant's settlement reaches nil, finish the move-out by itself: the bed is freed and the
 * tenant drops off the Tenants list (their history stays, and search still finds them).
 */
export async function finishIfSettled(ownerId: string, tenantId: string): Promise<boolean> {
  const s = await settlementFor(ownerId, tenantId);
  if (!s || !isNil(s) || s.tenant.status === "ACTIVE" || s.tenant.status === "MOVED_OUT") return false;
  await db.tenant.update({ where: { id: tenantId }, data: { status: "MOVED_OUT", moveOutDate: s.tenant.moveOutDate ?? today() } });
  await db.tenantRequest.updateMany({ where: { tenantId, status: "PENDING" }, data: { status: "DONE" } });
  return true;
}

/**
 * The move-out settlement as it will stand on the move-out day: today's dues plus the rent still to be billed
 * up to the move-out date, against the deposit. A draft: it changes as payments come in.
 */
export async function settlementDraft(ownerId: string, tenantId: string) {
  await syncRentCharges(ownerId, tenantId);
  const t = await db.tenant.findFirst({
    where: { id: tenantId, ownerId },
    include: { charges: { select: { amount: true, dueDate: true, type: true, period: true } }, payments: { select: { amount: true } } },
  });
  if (!t || !t.moveOutDate) return null;
  const s = summarizeLedger(t.charges, t.payments, today());
  const billed = new Set(t.charges.filter((c) => c.type === "RENT").map((c) => c.period));
  const toCome = duePeriods({ moveIn: t.billFrom ?? t.moveInDate, moveOut: t.moveOutDate, dueDay: t.rentDueDay, asOf: t.moveOutDate }).filter((p) => !billed.has(p.period)).length * t.monthlyRent;
  const refunded = t.payments.reduce((n, p) => n + Math.max(0, -p.amount), 0);
  const end = settle({ deposit: t.deposit, outstanding: s.outstanding + toCome, advance: s.advance, refunded });
  return { moveOut: t.moveOutDate, deposit: t.deposit, owedNow: Math.max(0, s.outstanding - s.advance), toCome, refund: end.refund, owes: end.owes };
}
