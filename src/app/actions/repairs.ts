"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCapActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { asLang, makeT } from "@/lib/i18n";
import { today } from "@/lib/dates";
import { canonicalCategory } from "@/lib/format";
import { findDuplicate } from "@/lib/duplicates";
import { normalizeBill } from "@/lib/image-hash";
import { REPAIR_CATEGORY } from "@/lib/repairs";
import { sendTemplate, templateNames } from "@/lib/whatsapp";
import { notifyTenant, tenantUrl } from "@/lib/notify";
import { alertOwner } from "@/lib/wa-care";
import { tellCaretakers } from "@/lib/wa-staff";
import type { FormState } from "@/components/action-form";
import { inFlow } from "@/lib/wa-flow-context";

const MAX_PHOTO_BASE64 = 3_500_000;
const clean = (v: FormDataEntryValue | null, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A line in the repair's history. The tenant sees only the ones marked visible (the state changes, never the money). */
async function log(complaintId: string, who: string, role: string, message: string, status: string | null, tenantVisible = false) {
  await db.maintenanceUpdate.create({ data: { complaintId, authorName: who, authorRole: role, message, status, tenantVisible } });
}

/** A short WhatsApp message to the tenant, in their own language. Best effort: the repair never waits for it. */
async function tellTenant(complaintId: string, key: "rpTenantAssigned" | "rpTenantClosed") {
  return inFlow("repair-updates", async () => {
  const c = await db.complaint.findUnique({ where: { id: complaintId }, select: { title: true, ownerId: true, tenantId: true, tenant: { select: { name: true, phone: true, language: true } }, owner: { select: { language: true } } } });
  if (!c?.tenant || !c.tenantId) return;
  const t = makeT(asLang(c.tenant.language ?? c.owner.language));
  // The alert on the tenant's phone and in My PG, whether or not WhatsApp is working.
  await notifyTenant({ ownerId: c.ownerId, tenantId: c.tenantId, flow: "repair-updates", body: t(key, { what: c.title }).slice(0, 400), url: await tenantUrl(c.ownerId, c.tenantId, "problem") });
  if (!c.tenant.phone) return;
  await sendTemplate({
    phone: c.tenant.phone,
    template: templateNames().maintenanceUpdate,
    language: c.tenant.language ?? c.owner.language,
    params: [c.tenant.name.split(" ")[0], t(key, { what: c.title }).slice(0, 900)],
  }).catch(() => undefined);
  });
}

/**
 * The staff member has phoned a fixer and now forwards the problem. The browser opens their own WhatsApp with the message ready
 * (that part needs no server); this records it: the fixer is saved for next time and the repair becomes "Fixer assigned".
 */
export async function forwardRepair(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireCapActor("repairs.manage");
  const { t } = await getT();
  const name = clean(fd.get("name"), 120);
  const phone = clean(fd.get("phone"), 30).replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const trade = clean(fd.get("trade"), 60) || null;
  if (!name || phone.length !== 10) return { error: t("rpErrFixer") };
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, status: true } });
  if (!c) return { error: t("rpErrClosed") };
  if (c.status === "CLOSED") return { error: t("rpErrClosed") };
  await db.fixer.upsert({ where: { ownerId_phone: { ownerId: owner.id, phone } }, create: { ownerId: owner.id, name, phone, trade }, update: { name, ...(trade ? { trade } : {}) } });
  const first = c.status === "OPEN";
  await db.complaint.update({ where: { id }, data: { status: "FIXER_ASSIGNED", assignedVendorName: name, assignedVendorPhone: phone, forwardedAt: new Date() } });
  await log(id, staff?.name ?? owner.name, role, `Forwarded to ${name} (${phone}).`, "FIXER_ASSIGNED", first);
  if (first) await tellTenant(id, "rpTenantAssigned");
  revalidatePath("/", "layout");
  return { ok: t("rpForwardedOk"), at: Date.now() };
}

/** Manual: put a "Fixer assigned" repair back to Open (the fixer fell through, the situation changed). */
export async function markRepairOpen(id: string): Promise<{ ok?: string; error?: string }> {
  const { owner, role, staff } = await requireCapActor("repairs.manage");
  const { t } = await getT();
  const r = await db.complaint.updateMany({ where: { id, ownerId: owner.id, status: "FIXER_ASSIGNED" }, data: { status: "OPEN" } });
  if (r.count) await log(id, staff?.name ?? owner.name, role, "Moved back to Open.", "OPEN", false);
  revalidatePath("/", "layout");
  return { ok: t("rpBackOpenOk") };
}

/**
 * Close with the bill, the amount and a comment: all three. The amount becomes an expense under Repairs & maintenance with the
 * photo attached, so the PG's costs and profit stay right.
 */
export async function closeRepair(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireCapActor("repairs.manage");
  const { t } = await getT();
  const comment = clean(fd.get("comment"), 500);
  const amount = Math.round(Number(clean(fd.get("amount"), 12).replace(/[,₹\s]/g, "")));
  const paidBy = clean(fd.get("paidBy"), 10) === "OTHER" ? "OTHER" : "CASH";
  const rawPhoto = clean(fd.get("photo"), MAX_PHOTO_BASE64 + 10);
  if (!comment) return { error: t("rpErrComment") };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return { error: t("rpErrAmount") };
  if (!rawPhoto || rawPhoto.length > MAX_PHOTO_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(rawPhoto)) return { error: t("rpErrPhoto") };
  const photo = await normalizeBill(Buffer.from(rawPhoto, "base64"));
  if (!photo) return { error: t("rpErrPhoto") };
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, title: true, status: true, propertyId: true, assignedVendorName: true, actualCost: true, property: { select: { name: true } } } });
  if (!c || c.status === "CLOSED") return { error: t("rpErrClosed") };
  const who = staff?.name ?? owner.name;
  const spentOn = today();
  const dup = await findDuplicate(owner.id, { sha256: photo.sha256, phash: photo.phash, amount, vendor: c.assignedVendorName, spentOn });
  await db.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        ownerId: owner.id,
        propertyId: c.propertyId,
        category: canonicalCategory(REPAIR_CATEGORY),
        amount,
        spentOn,
        vendor: c.assignedVendorName,
        note: `Repair: ${c.title}. ${comment}`.slice(0, 500),
        source: "MANUAL",
        paidBy,
        addedByName: staff?.name ?? null,
        addedByStaffId: staff?.id ?? null,
        mayBeDuplicate: !!dup,
        duplicateOfId: dup?.expenseId ?? null,
        receipt: { create: { mime: photo.mime, data: Uint8Array.from(photo.data), sha256: photo.sha256, phash: photo.phash } },
      },
    });
    await tx.complaint.update({
      where: { id },
      data: { status: "CLOSED", resolvedAt: new Date(), completedAt: new Date(), completionNote: comment, closedByName: who, actualCost: (c.actualCost ?? 0) + amount, expenseId: expense.id },
    });
    await tx.maintenanceUpdate.create({ data: { complaintId: id, authorName: who, authorRole: role, message: `Closed: ${comment} (₹${amount}).`, status: "CLOSED", tenantVisible: true } });
  });
  // The price was agreed on the call, so a high one is told to the owner afterwards, not asked for beforehand.
  if (amount > owner.maintenanceApprovalLimit) {
    const ot = makeT(asLang(owner.language));
    await inFlow("owner-repair-cost", () => alertOwner(owner.id, ot("rpOwnerCost", { pg: c.property?.name ?? owner.businessName ?? owner.name, amt: String(amount), what: c.title, limit: String(owner.maintenanceApprovalLimit), who }), { complaintId: id }).catch(() => undefined));
  }
  await tellTenant(id, "rpTenantClosed");
  revalidatePath("/", "layout");
  return { ok: t("rpClosedOk"), at: Date.now() };
}

/** Close a repair that cost nothing. The comment is still needed; the screen has already warned about the profit. */
export async function closeRepairNoCost(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireCapActor("repairs.manage");
  const { t } = await getT();
  const comment = clean(fd.get("comment"), 500);
  if (!comment) return { error: t("rpErrComment") };
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, status: true } });
  if (!c || c.status === "CLOSED") return { error: t("rpErrClosed") };
  const who = staff?.name ?? owner.name;
  await db.complaint.update({ where: { id }, data: { status: "CLOSED", resolvedAt: new Date(), completedAt: new Date(), completionNote: comment, closedByName: who } });
  await log(id, who, role, `Closed with no cost: ${comment}`, "CLOSED", true);
  await tellTenant(id, "rpTenantClosed");
  revalidatePath("/", "layout");
  return { ok: t("rpClosedOk"), at: Date.now() };
}

/** Closing is never final: staff can reopen. The expense it made stays (the money was paid); a second visit adds another. */
export async function reopenRepair(id: string): Promise<{ ok?: string; error?: string }> {
  const { owner, role, staff } = await requireCapActor("repairs.manage");
  const { t } = await getT();
  const r = await db.complaint.updateMany({ where: { id, ownerId: owner.id, status: "CLOSED" }, data: { status: "OPEN", resolvedAt: null } });
  if (r.count) await log(id, staff?.name ?? owner.name, role, "Reopened.", "OPEN", true);
  revalidatePath("/", "layout");
  return { ok: t("rpReopenedOk") };
}

/** The tenant says it is still not fixed. Their private My PG link is the key. */
export async function tenantReopenRepair(token: string, id: string): Promise<{ ok?: string; error?: string }> {
  const { t } = await getT();
  if (!/^[a-f0-9]{32}$/.test(token)) return { error: t("errBadLink") };
  const tenant = await db.tenant.findUnique({ where: { payToken: token }, select: { id: true, name: true, ownerId: true } });
  if (!tenant) return { error: t("errBadLink") };
  const c = await db.complaint.findFirst({ where: { id, tenantId: tenant.id, status: "CLOSED" }, select: { id: true, title: true } });
  if (!c) return { error: t("errBadLink") };
  await db.complaint.update({ where: { id }, data: { status: "OPEN", resolvedAt: null } });
  await log(id, tenant.name, "TENANT", "Tenant says it is still not fixed.", "OPEN", true);
  const owner = await db.owner.findUnique({ where: { id: tenant.ownerId }, select: { language: true } });
  const ot = makeT(asLang(owner?.language));
  await tellCaretakers(tenant.ownerId, ot("rpTenantReopenAlert", { name: tenant.name.split(" ")[0], what: c.title })).catch(() => undefined);
  revalidatePath("/", "layout");
  return { ok: t("rpTenantTold") };
}
