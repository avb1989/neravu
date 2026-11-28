import "server-only";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { payTokens } from "./paylink";
import { appOrigin } from "./url";
import { inFlow } from "./wa-flow-context";
import { notifyTenant } from "./notify";

/** One line, so the alert and the email read cleanly. */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " · ").replace(/ {2,}/g, " ").trim();

/**
 * Welcome a tenant who was just added, with their My PG link (pay, receipts, problems, move-out) and the manager's number.
 * Goes as an alert on their phone (if on), in My PG, and by email. Nothing goes on WhatsApp to tenants. Never throws.
 */
export async function sendWelcome(ownerId: string, tenantId: string): Promise<{ pushed: number; mailed: boolean } | null> {
  return inFlow("welcome", async () => {
  try {
    const tn = await db.tenant.findFirst({
      where: { id: tenantId, ownerId },
      select: { name: true, phone: true, language: true, property: { select: { name: true } }, owner: { select: { name: true, businessName: true, phone: true, language: true } } },
    });
    if (!tn) return null;
    const lang = asLang(tn.language ?? tn.owner.language);
    const token = (await payTokens(ownerId, [tenantId])).get(tenantId);
    const url = token ? `${await appOrigin()}/pay/${token}` : "";
    const pg = tn.property.name || tn.owner.businessName || tn.owner.name;
    const call = tn.owner.phone ?? "-";
    return notifyTenant({ ownerId, tenantId, flow: "welcome", lang, url: url || undefined, body: oneLine(makeT(lang)("welAuto", { pg, url: url || "-", phone: call })), facts: [[makeT(lang)("efManager"), call === "-" ? "" : call]] });
  } catch (e) {
    console.error("Welcome message failed:", (e as Error).message);
    return null;
  }
  });
}
