import "server-only";
import { db } from "./db";
import { asLang, makeT, type TFn } from "./i18n";
import { payTokens } from "./paylink";
import { appOrigin } from "./url";
import { notifyTenant } from "./notify";
import { currentFlow } from "./wa-flow-context";

/**
 * Tell a tenant about something that changed on their account (money not found in the bank, their deposit refund,
 * a move-out reminder). In the tenant's language, with their My PG link: an alert on their phone (if on), in My PG, and by email.
 * Nothing goes on WhatsApp to tenants. Never throws; says whether it was kept for the tenant.
 */
export async function tellTenant(ownerId: string, tenantId: string, text: (t: TFn, ctx: { url: string; pg: string; phone: string }) => string): Promise<boolean> {
  try {
    const tn = await db.tenant.findFirst({
      where: { id: tenantId, ownerId },
      select: { language: true, property: { select: { name: true } }, owner: { select: { language: true, businessName: true, name: true, phone: true } } },
    });
    if (!tn) return false;
    const lang = asLang(tn.language ?? tn.owner.language);
    const token = (await payTokens(ownerId, [tenantId])).get(tenantId);
    const url = token ? `${await appOrigin().catch(() => process.env.APP_URL ?? "")}/pay/${token}` : "";
    const pg = tn.property.name || tn.owner.businessName || tn.owner.name;
    const msg = text(makeT(lang), { url, pg, phone: tn.owner.phone ?? "-" }).replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
    await notifyTenant({ ownerId, tenantId, flow: currentFlow(), body: msg, url: url || undefined, lang });
    return true;
  } catch (e) {
    console.error("Tenant update failed:", (e as Error).message);
    return false;
  }
}
