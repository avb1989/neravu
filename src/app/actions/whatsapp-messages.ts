"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import type { Announcement } from "@/lib/announce";
import { announcementText } from "@/lib/announce-server";
import { asLang } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { isQuietHours } from "@/lib/dates";
import { tooMany } from "@/lib/throttle";
import { emailEnabled } from "@/lib/email";
import { notifyTenant, pushConfigured, tenantUrl } from "@/lib/notify";
import { inFlow } from "@/lib/wa-flow-context";

const KINDS: Announcement[] = ["WATER", "POWER", "PEST", "TANK", "NOTICE", "OWN"];
const MAX_RECIPIENTS = 200;

export type BulkAnnouncementResult = { ok?: string; error?: string; sent?: number; failed?: number };

/** Sends the announcement to the selected owner's active tenants: an alert on their phone, in My PG (Notices), and by email. Nothing goes on WhatsApp to tenants. */
export async function sendBulkAnnouncement(input: {
  kind: string;
  propertyId: string;
  when: string;
  note: string;
}): Promise<BulkAnnouncementResult> {
  return inFlow("announcement", async () => {
  const owner = await requireCap("messaging.manage");
  const { t } = await getT();
  if (!emailEnabled() && !(await pushConfigured())) return { error: t("waErrNotConnected") };
  if (isQuietHours()) return { error: t("waErrQuiet") };
  if (await tooMany(`wa-bulk:${owner.id}`, 3, 60 * 60 * 1000)) return { error: t("waErrTooMany") };

  const kind = input.kind as Announcement;
  if (!KINDS.includes(kind)) return { error: t("waErrKind") };
  const when = String(input.when ?? "").trim().slice(0, 80);
  const note = String(input.note ?? "").trim().slice(0, 500);
  if (kind !== "NOTICE" && kind !== "OWN" && !when) return { error: t("waErrWhen") };
  if ((kind === "NOTICE" || kind === "OWN") && !note) return { error: t("waErrNote") };

  const propertyId = input.propertyId === "ALL" ? undefined : input.propertyId;
  if (propertyId) {
    const property = await db.property.findFirst({ where: { id: propertyId, ownerId: owner.id }, select: { id: true } });
    if (!property) return { error: t("waErrProperty") };
  }

  const tenants = await db.tenant.findMany({
    where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] }, ...(propertyId ? { propertyId } : {}) },
    select: { id: true, name: true, phone: true, language: true, propertyId: true, property: { select: { name: true } } },
    orderBy: { name: "asc" },
    take: MAX_RECIPIENTS + 1,
  });
  if (!tenants.length) return { error: t("waErrNone") };
  if (tenants.length > MAX_RECIPIENTS) return { error: t("waErrTooBig", { max: String(MAX_RECIPIENTS) }) };

  let next = 0;
  let sent = 0;
  let failed = 0;
  const workers = Array.from({ length: Math.min(5, tenants.length) }, async () => {
    while (next < tenants.length) {
      const index = next++;
      const tenant = tenants[index];
      const lang = asLang(tenant.language ?? owner.language);
      const message = announcementText(kind, lang, {
        pg: tenant.property.name || owner.businessName || owner.name,
        when,
        note,
      });
      const alert = await notifyTenant({ ownerId: owner.id, tenantId: tenant.id, flow: "announcement", lang, body: message, url: await tenantUrl(owner.id, tenant.id, "notices") });
      const reached = alert.pushed > 0 || alert.mailed;
      await db.reminderLog.create({
        data: {
          ownerId: owner.id,
          tenantId: tenant.id,
          kind: "ANNOUNCEMENT",
          status: reached ? "SENT" : "FAILED",
          detail: reached ? `${kind}: ${message.slice(0, 160)}` : "Not reached: no email on file and alerts are off (it is in My PG)",
        },
      });
      if (reached) sent++;
      else failed++;
    }
  });
  await Promise.all(workers);
  // Kept so the tenants can read it again in My PG (their Notices tile).
  if (sent > 0) await db.notice.create({ data: { ownerId: owner.id, propertyId: propertyId ?? null, kind, whenText: when || null, note: note || null } });
  revalidatePath("/announce");
  revalidatePath("/auto-reminders");
  return {
    ok: `${t("waSendDone", { sent: String(sent), failed: String(failed) })}`,
    sent,
    failed,
  };
  });
}
