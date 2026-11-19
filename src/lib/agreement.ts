import "server-only";
import { db } from "./db";
import { tellTenant } from "./tell-tenant";
import { inFlow } from "./wa-flow-context";

/**
 * The notice period changed, so the agreement changed. Everyone who is staying is told on WhatsApp that it did, with a link
 * straight to the Rent agreement in their My PG. Their approval is not asked: My PG always shows the latest agreement, and the
 * new number applies to them from now on. Tenants added from now on simply see the new text. Returns how many were told.
 */
export async function agreementChanged(ownerId: string, oldDays: number, newDays: number): Promise<number> {
  return inFlow("agreement-changed", async () => {
  if (oldDays === newDays) return 0;
  const tenants = await db.tenant.findMany({ where: { ownerId, status: "ACTIVE" }, select: { id: true } });
  for (const t of tenants) {
    await tellTenant(ownerId, t.id, (tr, { url, pg }) => tr("agrNudge", { pg, days: newDays, old: oldDays, url: url ? `${url}#agreement` : "-" }));
  }
  return tenants.length;
  });
}
