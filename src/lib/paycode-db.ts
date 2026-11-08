import "server-only";
import { db } from "./db";
import { periodKey, today } from "./dates";
import { assignMonthlyCodes } from "./paycode";

/**
 * Give everyone staying this month's paise tag. It runs the first time anything needs a code in a new month:
 * people who already have this month's code keep it, everyone else gets a fresh one (never last month's, never
 * one already in use this month).
 */
export async function rotatePayCodes(ownerId: string, asOf: Date = today()): Promise<void> {
  const period = periodKey(asOf);
  const tenants = await db.tenant.findMany({
    where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
    select: { id: true, monthlyRent: true, payCode: true, payCodePeriod: true },
  });
  const stale = tenants.filter((t) => t.payCodePeriod !== period);
  if (!stale.length) return;
  const keep = tenants.filter((t) => t.payCodePeriod === period && t.payCode).map((t) => ({ rent: t.monthlyRent, code: t.payCode! }));
  const next = assignMonthlyCodes(stale.map((t) => ({ id: t.id, rent: t.monthlyRent, prev: t.payCode })), keep);
  for (const t of stale) {
    await db.tenant.update({ where: { id: t.id }, data: { prevPayCode: t.payCode, payCode: next.get(t.id)!, payCodePeriod: period } });
  }
}

/** This tenant's paise tag for this month. */
export async function ensurePayCode(ownerId: string, tenantId: string): Promise<number | null> {
  await rotatePayCodes(ownerId);
  const me = await db.tenant.findUnique({ where: { id: tenantId }, select: { payCode: true } });
  return me?.payCode ?? null;
}
