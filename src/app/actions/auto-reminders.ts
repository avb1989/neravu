"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap, requireOwner } from "@/lib/auth";
import { ownerSelect, runForOwner } from "@/lib/auto-reminders";
import { getT } from "@/lib/i18n/server";
import { tooMany } from "@/lib/throttle";
import { isQuietHours } from "@/lib/dates";
import { sendText, whatsappConfigured } from "@/lib/whatsapp";
import { inWindow } from "@/lib/wa-care";
import { emailEnabled } from "@/lib/email";
import { pushConfigured } from "@/lib/notify";
import { waNumber } from "@/lib/whatsapp-utils";
import type { FormState } from "@/components/action-form";
import { inFlow } from "@/lib/wa-flow-context";

const BEFORE = [0, 1, 2, 3, 5, 7];
const EVERY = [0, 2, 3, 5, 7];

export async function saveAutoReminders(_: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireCap("messaging.manage");
  const { t } = await getT();
  const enabled = fd.get("enabled") === "on";
  const before = Number(fd.get("before"));
  const every = Number(fd.get("every"));
  if (!BEFORE.includes(before) || !EVERY.includes(every)) return { error: t("autoNotConnected") };
  if (enabled && !emailEnabled() && !(await pushConfigured())) return { error: t("autoNeedWhatsapp") };
  await db.owner.update({ where: { id: owner.id }, data: { autoReminders: enabled, remindersTurnedOn: false, remindBefore: before, remindOverdueEvery: every, autoReceipts: fd.get("receipts") === "on" } });
  revalidatePath("/", "layout");
  return { ok: t("autoSaved"), at: Date.now() };
}

/** The owner runs today's reminders right now, instead of waiting for the daily job. */
export async function sendRemindersNow(): Promise<{ ok?: string; error?: string }> {
  return inFlow("rent-reminder", async () => {
  const owner = await requireCap("messaging.manage");
  const { t } = await getT();
  if (!emailEnabled() && !(await pushConfigured())) return { error: t("autoNeedWhatsapp") };
  if (isQuietHours()) return { error: t("quietHours") };
  if (await tooMany(`rem-now:${owner.id}`, 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const row = await db.owner.findUnique({ where: { id: owner.id }, select: ownerSelect });
  if (!row) return { error: "?" };
  const r = await runForOwner(row);
  revalidatePath("/", "layout");
  return { ok: t("autoSentResult", { sent: r.sent, failed: r.failed }), ...(r.stopped ? { error: r.stopped } : {}) };
  });
}

/** A sample message to the owner's own phone: proves WhatsApp works for the owner. A plain message, so the owner must have written to the number in the last 24 hours. */
export async function sendTestMessage(): Promise<{ ok?: string; error?: string }> {
  return inFlow("owner-test", async () => {
  const owner = await requireCap("messaging.manage");
  const { t } = await getT();
  if (!whatsappConfigured()) return { error: t("autoNeedWhatsapp") };
  if (!owner.phone || owner.phone.replace(/\D/g, "").length < 10) return { error: t("autoTestNeedPhone") };
  if (await tooMany(`rem-test:${owner.id}`, 5, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  if (!(await inWindow(owner.phone))) return { error: t("autoTestWindow") };
  const res = await sendText(waNumber(owner.phone) ?? owner.phone, "Neravu test message: WhatsApp is working.");
  await db.reminderLog.create({
    data: { ownerId: owner.id, kind: "TEST", status: res.ok ? "SENT" : "FAILED", detail: res.ok ? null : res.detail.slice(0, 200) },
  });
  revalidatePath("/auto-reminders");
  return res.ok ? { ok: t("autoTestOk") } : { error: t("autoTestFail", { why: res.detail }) };
  });
}

/** The owner has seen the note that rent reminders were switched on for them. */
export async function dismissRemindersNote(): Promise<{ ok?: string; error?: string }> {
  const owner = await requireOwner();
  await db.owner.update({ where: { id: owner.id }, data: { remindersTurnedOn: false } });
  revalidatePath("/dashboard");
  return {};
}
