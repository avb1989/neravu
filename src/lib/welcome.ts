import "server-only";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { payTokens } from "./paylink";
import { appOrigin } from "./url";
import { sendTemplate, templateNames, whatsappConfigured, type SendResult } from "./whatsapp";
import { inFlow } from "./wa-flow-context";
import { notifyTenant } from "./notify";

/** Meta's "this template does not exist (in this language)". */
const missingTemplate = (r: SendResult) => !r.ok && /#132001\b/.test(r.detail);

/** A template value may not contain new lines, tabs or more than 4 spaces in a row. */
const oneLine = (s: string) => s.replace(/[\r\n\t]+/g, " · ").replace(/ {2,}/g, " ").trim();

/**
 * Welcome a tenant who was just added, on WhatsApp, with their My PG link (pay, receipts, problems,
 * move-out) and the manager's number. Uses the `tenant_welcome` template; until Meta has approved it,
 * the already approved announcement template carries the same words. Logged like every other message,
 * so the tenant page and the message log can say whether it went. Never throws.
 */
export async function sendWelcome(ownerId: string, tenantId: string): Promise<{ ok: boolean; detail: string } | null> {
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
    const first = tn.name.split(" ")[0];
    const call = tn.owner.phone ?? "-";
    // Kept in My PG (and pushed, if they already have alerts on), whether or not WhatsApp is working.
    await notifyTenant({ ownerId, tenantId, flow: "welcome", lang, url: url || undefined, body: oneLine(makeT(lang)("welAuto", { pg, url: url || "-", phone: call })), facts: [[makeT(lang)("efManager"), call === "-" ? "" : call]] });
    if (!whatsappConfigured() || !tn.phone) return null;

    let res = await sendTemplate({ phone: tn.phone, template: templateNames().welcome, language: lang, params: [first, pg, url || "-", call] });
    if (missingTemplate(res)) {
      const t = makeT(lang);
      const text = oneLine(t("welAuto", { pg, url: url || "-", phone: call }));
      res = await sendTemplate({ phone: tn.phone, template: templateNames().announcement, language: lang, params: [first, text] });
    }
    await db.reminderLog.create({
      data: { ownerId, tenantId, kind: "WELCOME", status: res.ok ? "SENT" : "FAILED", detail: res.ok ? null : res.detail.slice(0, 200) },
    });
    return { ok: res.ok, detail: res.ok ? "" : res.detail };
  } catch (e) {
    console.error("Welcome message failed:", (e as Error).message);
    return { ok: false, detail: "error" };
  }
  });
}
