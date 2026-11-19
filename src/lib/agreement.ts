import "server-only";
import { db } from "./db";
import { agreementPending } from "./notice";
import { tellTenant } from "./tell-tenant";

/** Ask one tenant, on WhatsApp, to read and accept the agreement as it stands now. Never throws. */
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
 * The notice period changed: everyone who is staying under the old text is now asked to accept the new one.
 * Tenants added from now on simply get the new text. Returns how many tenants were asked.
 */
export async function agreementChanged(ownerId: string, oldDays: number, newDays: number): Promise<number> {
  if (oldDays === newDays) return 0;
  // Remember what each tenant who has not agreed to anything yet was signed up under.
  await db.tenant.updateMany({ where: { ownerId, status: "ACTIVE", agreementDays: null }, data: { agreementDays: oldDays } });
  const tenants = await db.tenant.findMany({ where: { ownerId, status: "ACTIVE" }, select: { id: true, agreementDays: true } });
  const ask = tenants.filter((t) => agreementPending(t.agreementDays, newDays));
  for (const t of ask) await nudgeAgreement(ownerId, t.id);
  return ask.length;
}
