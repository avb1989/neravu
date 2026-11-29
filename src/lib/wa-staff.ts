import "server-only";
import { db } from "./db";
import { waNumber } from "./whatsapp-utils";
import { sendText, sendTemplate, careTemplates } from "./whatsapp";
import { alertOwner, inWindow } from "./wa-care";
import { asLang, makeT, type TFn } from "./i18n";
import { appOrigin } from "./url";
import { allowed, parseRoles } from "./permissions";
import { inFlow } from "./wa-flow-context";
import { notifyTeam } from "./notify";

/** Tell the owner and every active caretaker, as a normal message when WhatsApp allows, else the alert template. */
export async function tellCaretakers(ownerId: string, text: string): Promise<void> {
  return inFlow("staff-alerts", async () => {
  const [owner, staff] = await Promise.all([
    db.owner.findUnique({ where: { id: ownerId }, select: { language: true, businessName: true, name: true } }),
    db.staff.findMany({ where: { ownerId, active: true }, select: { phone: true, whatsappPhone: true } }),
  ]);
  if (!owner) return;
  await alertOwner(ownerId, text).catch(() => undefined);
  for (const s of staff) {
    const phone = s.whatsappPhone ?? s.phone;
    if (await inWindow(phone)) await sendText(waNumber(phone) ?? phone, text);
    else await sendTemplate({ phone, template: careTemplates().alert, language: owner.language, params: [owner.businessName ?? owner.name, text] });
  }
  });
}

/**
 * Something new for the caretakers to act on (a tenant's problem, a deposit asked back, a new enquiry): each active
 * caretaker gets it on WhatsApp, in their own language, straight away. A PG with no caretaker: the owner gets it.
 * A normal message when WhatsApp allows (they wrote in the last 24 hours), else the approved alert template.
 * Never throws: the tenant's request is already saved.
 */
export async function alertStaff(ownerId: string, text: (t: TFn, origin: string) => string, path?: string): Promise<void> {
  return inFlow("staff-alerts", async () => {
  try {
    // Every team member who turned alerts on gets it on their phone too, whether or not WhatsApp is working.
    await notifyTeam({ ownerId, flow: "staff-alerts", text, path });
    const [owner, staff, origin] = await Promise.all([
      db.owner.findUnique({ where: { id: ownerId }, select: { language: true, businessName: true, name: true } }),
      db.staff.findMany({ where: { ownerId, active: true }, select: { phone: true, whatsappPhone: true, language: true } }),
      appOrigin().catch(() => process.env.APP_URL ?? ""),
    ]);
    if (!owner) return;
    if (!staff.length) {
      await alertOwner(ownerId, text(makeT(asLang(owner.language)), origin));
      return;
    }
    for (const s of staff) {
      const lang = asLang(s.language ?? owner.language);
      const msg = text(makeT(lang), origin);
      const phone = s.whatsappPhone ?? s.phone;
      if (await inWindow(phone)) await sendText(waNumber(phone) ?? phone, msg);
      else await sendTemplate({ phone, template: careTemplates().alert, language: lang, params: [owner.businessName ?? owner.name, msg] });
    }
  } catch (e) {
    console.error("Caretaker alert failed:", (e as Error).message);
  }
  });
}

/**
 * Every active staff member whose role can do the bank check (accountant, co-owner) gets this on WhatsApp, in their own language.
 * The owner is told separately. A normal message when WhatsApp allows, else the approved alert template. Never throws.
 */
export async function alertFinanceStaff(ownerId: string, text: (t: TFn, origin: string) => string): Promise<void> {
  try {
    const [owner, staff, origin] = await Promise.all([
      db.owner.findUnique({ where: { id: ownerId }, select: { language: true, businessName: true, name: true } }),
      db.staff.findMany({ where: { ownerId, active: true }, select: { phone: true, whatsappPhone: true, language: true, roles: true } }),
      appOrigin().catch(() => process.env.APP_URL ?? ""),
    ]);
    if (!owner) return;
    for (const s of staff) {
      if (!allowed({ owner: false, roles: parseRoles(s.roles) }, "finance.edit")) continue;
      const lang = asLang(s.language ?? owner.language);
      const msg = text(makeT(lang), origin);
      const phone = s.whatsappPhone ?? s.phone;
      if (await inWindow(phone)) await sendText(waNumber(phone) ?? phone, msg);
      else await sendTemplate({ phone, template: careTemplates().alert, language: lang, params: [owner.businessName ?? owner.name, msg] });
    }
  } catch (e) {
    console.error("Finance staff alert failed:", (e as Error).message);
  }
}
