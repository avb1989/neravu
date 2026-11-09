"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { announcementText, type Announcement } from "@/lib/announce";
import { asLang } from "@/lib/i18n";
import { isQuietHours } from "@/lib/dates";
import { tooMany } from "@/lib/throttle";
import { sendTemplate, templateNames, whatsappConfigured } from "@/lib/whatsapp";

const KINDS: Announcement[] = ["WATER", "POWER", "PEST", "TANK", "NOTICE", "OWN"];
const MAX_RECIPIENTS = 200;

export type BulkAnnouncementResult = { ok?: string; error?: string; sent?: number; failed?: number };

/** Sends one approved WhatsApp template to the selected owner's active tenants. */
export async function sendBulkAnnouncement(input: {
  kind: string;
  propertyId: string;
  when: string;
  note: string;
}): Promise<BulkAnnouncementResult> {
  const owner = await requireOwner();
  if (!whatsappConfigured()) return { error: "WhatsApp is not connected. Ask the Neravu administrator to finish the Cloud API setup." };
  if (isQuietHours()) return { error: "Messages can be sent between 8:00 am and 9:00 pm." };
  if (await tooMany(`wa-bulk:${owner.id}`, 3, 60 * 60 * 1000)) return { error: "Too many bulk sends. Please try again later." };

  const kind = input.kind as Announcement;
  if (!KINDS.includes(kind)) return { error: "Choose a valid message type." };
  const when = String(input.when ?? "").trim().slice(0, 80);
  const note = String(input.note ?? "").trim().slice(0, 500);
  if (kind !== "NOTICE" && kind !== "OWN" && !when) return { error: "Add the date or time for this announcement." };
  if ((kind === "NOTICE" || kind === "OWN") && !note) return { error: "Write the message before sending." };

  const propertyId = input.propertyId === "ALL" ? undefined : input.propertyId;
  if (propertyId) {
    const property = await db.property.findFirst({ where: { id: propertyId, ownerId: owner.id }, select: { id: true } });
    if (!property) return { error: "That property does not belong to your account." };
  }

  const tenants = await db.tenant.findMany({
    where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] }, ...(propertyId ? { propertyId } : {}) },
    select: { id: true, name: true, phone: true, language: true, propertyId: true, property: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: MAX_RECIPIENTS + 1,
  });
  if (!tenants.length) return { error: "There are no active tenants in this selection." };
  if (tenants.length > MAX_RECIPIENTS) return { error: `This send has more than ${MAX_RECIPIENTS} tenants. Select one property at a time.` };

  const template = templateNames().announcement;
  let next = 0;
  let sent = 0;
  let failed = 0;
  let stopped: string | undefined;
  const workers = Array.from({ length: Math.min(5, tenants.length) }, async () => {
    while (next < tenants.length && !stopped) {
      const index = next++;
      const tenant = tenants[index];
      const lang = asLang(tenant.language ?? owner.language);
      const message = announcementText(kind, lang, {
        pg: tenant.property.name || owner.businessName || owner.name,
        when,
        note,
      });
      const result = await sendTemplate({
        phone: tenant.phone,
        template,
        language: lang,
        params: [tenant.name.split(" ")[0], `${tenant.property.name || owner.businessName || owner.name}: ${message}`],
      });
      await db.reminderLog.create({
        data: {
          ownerId: owner.id,
          tenantId: tenant.id,
          kind: "ANNOUNCEMENT",
          status: result.ok ? "SENT" : "FAILED",
          detail: result.ok ? `${kind}: ${message.slice(0, 160)}` : result.detail.slice(0, 200),
        },
      });
      if (result.ok) sent++;
      else {
        failed++;
        if (result.reason === "auth" || result.reason === "off") stopped = result.detail;
      }
    }
  });
  await Promise.all(workers);
  revalidatePath("/announce");
  revalidatePath("/auto-reminders");
  return {
    ok: `WhatsApp send finished: ${sent} accepted by Meta, ${failed} failed.${stopped ? ` Stopped: ${stopped}` : ""}`,
    sent,
    failed,
    ...(stopped ? { error: stopped } : {}),
  };
}
