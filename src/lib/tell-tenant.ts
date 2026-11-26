import "server-only";
import { db } from "./db";
import { asLang, makeT, type TFn } from "./i18n";
import { payTokens } from "./paylink";
import { appOrigin } from "./url";
import { inWindow } from "./wa-care";
import { sendTemplate, sendText, templateNames, whatsappConfigured } from "./whatsapp";
import { waNumber } from "./whatsapp-utils";
import { notifyTenant } from "./notify";
import { currentFlow } from "./wa-flow-context";

/**
 * Tell a tenant, on WhatsApp, about something that changed on their account (money not found in the bank,
 * their deposit refund). In the tenant's language, with their My PG link. A normal message when they wrote
 * in the last 24 hours, else the approved announcement template. Logged as "Update". Never throws; says whether the tenant was reached.
 */
export async function tellTenant(ownerId: string, tenantId: string, text: (t: TFn, ctx: { url: string; pg: string; phone: string }) => string): Promise<boolean> {
  try {
    const tn = await db.tenant.findFirst({
      where: { id: tenantId, ownerId },
      select: { name: true, phone: true, language: true, property: { select: { name: true } }, owner: { select: { language: true, businessName: true, name: true, phone: true } } },
    });
    if (!tn) return false;
    const lang = asLang(tn.language ?? tn.owner.language);
    const token = (await payTokens(ownerId, [tenantId])).get(tenantId);
    const url = token ? `${await appOrigin().catch(() => process.env.APP_URL ?? "")}/pay/${token}` : "";
    const pg = tn.property.name || tn.owner.businessName || tn.owner.name;
    const msg = text(makeT(lang), { url, pg, phone: tn.owner.phone ?? "-" }).replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
    const first = tn.name.split(" ")[0];
    // The alert on the tenant's own phone and in My PG, whether or not WhatsApp is working.
    const pushed = (await notifyTenant({ ownerId, tenantId, flow: currentFlow(), body: msg, url: url || undefined, lang })).pushed;
    if (!whatsappConfigured() || !tn.phone) return pushed > 0;
    const res = (await inWindow(tn.phone))
      ? await sendText(waNumber(tn.phone) ?? tn.phone, msg)
      : await sendTemplate({ phone: tn.phone, template: templateNames().announcement, language: lang, params: [first, msg] });
    await db.reminderLog.create({ data: { ownerId, tenantId, kind: "UPDATE", status: res.ok ? "SENT" : "FAILED", detail: res.ok ? msg.slice(0, 200) : res.detail.slice(0, 200) } });
    return res.ok || pushed > 0;
  } catch (e) {
    console.error("Tenant update failed:", (e as Error).message);
    return false;
  }
}
