import "server-only";
import { db } from "./db";
import { today } from "./dates";
import { syncRentCharges } from "./ledger";
import { chargeStates, openChargeStates, type ChargeState } from "./charge-pay";
import { parseElectricityDescription } from "./electricity";
import { fmtPeriod } from "./format";
import type { Lang, TFn } from "./i18n";

const CHARGE_SELECT = { id: true, type: true, description: true, period: true, dueDate: true, amount: true, chargeNo: true } as const;

/** What a tenant owes, charge by charge: each with its own reference, what was paid and what is open. */
export async function tenantChargeStates(tenantId: string, opts: { sync?: { ownerId: string } } = {}): Promise<ChargeState<{ id: string; type: string; description: string; period: string | null; dueDate: Date; amount: number; chargeNo: number }>[]> {
  if (opts.sync) await syncRentCharges(opts.sync.ownerId, tenantId);
  const tn = await db.tenant.findUnique({ where: { id: tenantId }, select: { charges: { select: CHARGE_SELECT }, payments: { select: { chargeId: true, amount: true } } } });
  return chargeStates(tn?.charges ?? [], tn?.payments ?? [], today());
}

export async function openChargesOfTenant(tenantId: string, opts: { sync?: { ownerId: string } } = {}) {
  return (await tenantChargeStates(tenantId, opts)).filter((c) => c.open > 0);
}

/** Every charge with something open, across the owner's tenants, for "record a payment". */
export async function openChargesOfOwner(ownerId: string, limit = 400) {
  const tenants = await db.tenant.findMany({
    where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
    select: { id: true, name: true, charges: { select: CHARGE_SELECT }, payments: { select: { chargeId: true, amount: true } } },
    orderBy: { name: "asc" },
  });
  const now = today();
  const out: { tenantName: string; tenantId: string; c: ChargeState<{ id: string; type: string; description: string; period: string | null; dueDate: Date; amount: number; chargeNo: number }> }[] = [];
  for (const t of tenants) for (const c of openChargeStates(t.charges, t.payments, now)) out.push({ tenantName: t.name, tenantId: t.id, c });
  return out.slice(0, limit);
}

/** "Rent · November 2026", "Security deposit", "Electricity · …": what a charge is, in words. */
export function chargeLabel(t: TFn, lang: Lang, c: { type: string; period: string | null; description: string }): string {
  const e = parseElectricityDescription(c.description);
  if (e) return t("elecChargeLabel", { month: fmtPeriod(e.period, lang), room: e.room, days: e.days, total: e.total });
  if (c.type === "RENT" && c.period) return t("rentForMonth", { month: fmtPeriod(c.period, lang) });
  if (c.type === "DEPOSIT") return t("charge_DEPOSIT");
  return c.description;
}

/** Which open charge does an incoming amount belong to? The one with exactly that amount open, else the oldest that can take it. */
export async function pickChargeFor(tenantId: string, rupees: number, ownerId?: string): Promise<{ id: string; open: number } | null> {
  const open = await openChargesOfTenant(tenantId, ownerId ? { sync: { ownerId } } : {});
  return open.find((c) => c.open === rupees) ?? open.find((c) => c.open >= rupees) ?? null;
}
