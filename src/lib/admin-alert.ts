import "server-only";
import { inFlow } from "./wa-flow-context";
import { careTemplates, sendTemplate, sendText } from "./whatsapp";
import { inWindow } from "./wa-care";
import { appOrigin } from "./url";
import { waNumber } from "./whatsapp-utils";

/** The WhatsApp number of the person who runs Neravu. Set ADMIN_ALERT_PHONE to change it without touching the code. */
export const adminAlertPhone = () => process.env.ADMIN_ALERT_PHONE?.trim() || "8879615931";

/**
 * Tell the person who runs Neravu that someone signed up and waits for approval. A normal message when that number wrote to Neravu in the last
 * 23 hours (WhatsApp allows it then), otherwise the same approved alert message the owner alerts use. Best effort: never throws, and the sign-up
 * does not depend on it, because the approval also waits in Admin, Approvals.
 */
export async function alertAdminNewSignup(o: { name: string; phone: string }): Promise<void> {
  try {
    await inFlow("admin-signup", async () => {
      const to = adminAlertPhone();
      if (!waNumber(to)) return;
      const link = `${await appOrigin()}/admin/approvals`;
      const text = `New sign-up waiting for your approval: ${o.name}, ${o.phone}. Approve or reject: ${link}`;
      const res = (await inWindow(to)) ? await sendText(waNumber(to)!, text) : await sendTemplate({ phone: to, template: careTemplates().alert, language: "en", params: ["Neravu admin", text] });
      if (!res.ok && res.reason !== "off") console.error("Admin sign-up alert not sent:", res.detail);
    });
  } catch (e) {
    console.error("Admin sign-up alert failed:", (e as Error).message);
  }
}
