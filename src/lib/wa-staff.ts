import "server-only";
import { db } from "./db";
import { waNumber } from "./whatsapp-utils";
import { sendText, sendTemplate, careTemplates } from "./whatsapp";
import { alertOwner, inWindow } from "./wa-care";

/** Tell the owner and every active caretaker, as a normal message when WhatsApp allows, else the alert template. */
export async function tellCaretakers(ownerId: string, text: string): Promise<void> {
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
}
