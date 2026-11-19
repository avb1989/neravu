"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap, requireCapActor } from "@/lib/auth";
import { earliestMoveOut } from "@/lib/notice";
import { recordEarlyLeave } from "@/lib/notice-check";
import { settlementDraft } from "@/lib/refund";
import { rupees } from "@/lib/format";
import { today } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";

/** Owner accepts a tenant's request to leave: the tenant goes on notice with that date. */
export async function acceptLeave(id: string): Promise<{ ok?: string; error?: string }> {
  const { owner, staff } = await requireCapActor("tenants.manage");
  const { t } = await getT();
  const r = await db.tenantRequest.findFirst({ where: { id, ownerId: owner.id, status: "PENDING", kind: "NOTICE" }, include: { tenant: true } });
  if (!r || !r.date) return { error: t("claimGone") };
  if (r.tenant.status === "ACTIVE") {
    await db.tenant.update({ where: { id: r.tenantId }, data: { status: "NOTICE", noticeDate: today(), moveOutDate: r.date } });
    // The tenant asked under the notice period of that day. If it has been raised since, accepting this date is an early leave:
    // kept on the record, with the owner told, like any other.
    const earliest = earliestMoveOut(owner.noticeDays, today(r.createdAt));
    if (r.date < earliest) {
      await recordEarlyLeave(owner.id, r.tenantId, r.tenant.name, staff?.name ?? owner.name, { moveOut: r.date, earliest, days: owner.noticeDays, reason: "Asked by the tenant before the notice period was raised" });
    }
  }
  await db.tenantRequest.update({ where: { id }, data: { status: "DONE" } });
  revalidatePath("/", "layout");
  // The settlement draft is ready at once: say what it comes to.
  const d = await settlementDraft(owner.id, r.tenantId);
  if (!d) return { ok: t("noticeRecorded") };
  return { ok: d.owes > 0 ? t("noticeDraftOwes", { amt: rupees(d.owes) }) : t("noticeDraftRefund", { amt: rupees(d.refund) }) };
}

export async function dismissRequest(id: string): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("tenants.manage");
  await db.tenantRequest.updateMany({ where: { id, ownerId: owner.id, status: "PENDING" }, data: { status: "DISMISSED" } });
  revalidatePath("/", "layout");
  return { ok: "ok" };
}

/** Pause all reminders for one tenant (illness, agreed delay…), or resume them. */
export async function pauseReminders(tenantId: string, days: number): Promise<void> {
  const owner = await requireCap("tenants.manage");
  const until = days > 0 ? new Date(Date.now() + Math.min(days, 90) * 86400_000) : null;
  await db.tenant.updateMany({ where: { id: tenantId, ownerId: owner.id }, data: { remindersPausedUntil: until } });
  revalidatePath("/", "layout");
}
