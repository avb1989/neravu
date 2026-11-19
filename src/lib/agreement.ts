import "server-only";
import { db } from "./db";
import { agreementPending } from "./notice";
import { tellTenant } from "./tell-tenant";

/** Tell one tenant, on WhatsApp, that the agreement changed and where to read it. Nothing is asked of them. Never throws. */
export async function nudgeAgreement(ownerId: string, tenantId: string): Promise<void> {
  const [o, tn] = await Promise.all([
    db.owner.findUnique({ where: { id: ownerId }, select: { noticeDays: true } }),
    db.tenant.findFirst({ where: { id: tenantId, ownerId }, select: { agreementDays: true } }),
  ]);
  if (!o || !tn || !agreementPending(tn.agreementDays, o.noticeDays)) return;
  await tellTenant(ownerId, tenantId, (t, { url, pg }) =>
    t("agrNudge", { pg, days: o.noticeDays, old: tn.agreementDays ?? o.noticeDays, url: url ? `${url}/agreement` : "-" }));
}

/**
 * The notice period changed: everyone who is staying is told (My PG shows a card, WhatsApp says to check the agreement there).
 * Their approval is not asked, and the new number applies to them from now on. Tenants added from now on simply see the new text.
 * Returns how many tenants were told.
 */
export async function agreementChanged(ownerId: string, oldDays: number, newDays: number): Promise<number> {
  if (oldDays === newDays) return 0;
  // Remember which text each tenant has seen, so My PG can say what changed.
  await db.tenant.updateMany({ where: { ownerId, status: "ACTIVE", agreementDays: null }, data: { agreementDays: oldDays } });
  const tenants = await db.tenant.findMany({ where: { ownerId, status: "ACTIVE" }, select: { id: true, agreementDays: true } });
  const tell = tenants.filter((t) => agreementPending(t.agreementDays, newDays));
  for (const t of tell) await nudgeAgreement(ownerId, t.id);
  return tell.length;
}
