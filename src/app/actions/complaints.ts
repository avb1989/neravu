"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { requireActor, requireOwner } from "@/lib/auth";
import { optStr, str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import { sendTemplate, templateNames } from "@/lib/whatsapp";
import type { FormState } from "@/components/action-form";

const STATUSES = ["OPEN", "ACKNOWLEDGED", "ASSIGNED", "SCHEDULED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "RESOLVED", "REOPENED"];

export async function createComplaint(_: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireActor();
  const { t } = await getT();
  const title = str(fd, "title").slice(0, 200);
  if (!title) return { error: t("complaintTitleLabel") };
  const tenantId = optStr(fd, "tenantId");
  let propertyId: string | null = optStr(fd, "propertyId");
  if (propertyId) {
    const property = await db.property.findFirst({ where: { id: propertyId, ownerId: owner.id }, select: { id: true } });
    if (!property) return { error: t("whichTenant") };
  }
  if (tenantId) {
    const tenant = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id }, select: { propertyId: true } });
    if (!tenant) return { error: t("whichTenant") };
    if (propertyId && propertyId !== tenant.propertyId) return { error: t("whichTenant") };
    propertyId = tenant.propertyId;
  }
  const audioFile = fd.get("audio");
  let audio: { data: Uint8Array<ArrayBuffer>; mime: string } | null = null;
  if (audioFile instanceof File && audioFile.size > 0) {
    const allowed = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/ogg", "audio/aac"];
    if (audioFile.size > 6 * 1024 * 1024 || !allowed.includes(audioFile.type)) return { error: "Attach an audio note under 6 MB in a supported audio format." };
    const bytes = new Uint8Array(new ArrayBuffer(audioFile.size));
    bytes.set(new Uint8Array(await audioFile.arrayBuffer()));
    audio = { data: bytes, mime: audioFile.type };
  }
  const source = role === "STAFF" ? "CARETAKER" : "OWNER";
  await db.complaint.create({
    data: {
      ownerId: owner.id,
      tenantId,
      propertyId,
      title,
      details: optStr(fd, "details")?.slice(0, 1000) ?? null,
      source,
      reportedByStaffId: staff?.id ?? null,
      reportedByName: staff?.name ?? owner.name,
      audio: audio?.data ? Buffer.from(audio.data) : undefined,
      audioMime: audio?.mime,
    },
  });
  revalidatePath("/", "layout");
  return { ok: t("complaintAdded"), at: Date.now() };
}

export async function setComplaintStatus(id: string, status: string): Promise<void> {
  const { owner } = await requireActor();
  if (!STATUSES.includes(status) || ["COMPLETED", "RESOLVED"].includes(status)) return;
  await db.complaint.updateMany({ where: { id, ownerId: owner.id }, data: { status, ...(status === "COMPLETED" ? { completedAt: new Date() } : {}), ...(status === "RESOLVED" ? { resolvedAt: new Date(), completedAt: new Date() } : {}), ...(status === "REOPENED" ? { resolvedAt: null } : {}) } });
  revalidatePath("/", "layout");
}

export async function deleteComplaint(id: string): Promise<void> {
  const owner = await requireOwner();
  await db.complaint.deleteMany({ where: { id, ownerId: owner.id } });
  revalidatePath("/", "layout");
}



async function notifyMaintenanceTenant(complaintId: string, message: string, resolution = false) {
  const ticket = await db.complaint.findUnique({
    where: { id: complaintId },
    select: { notificationPreference: true, tenant: { select: { name: true, phone: true, language: true } } },
  });
  if (!ticket?.tenant?.phone) return;
  if (ticket.notificationPreference === "RESOLUTION_ONLY" && !resolution) return;
  await sendTemplate({
    phone: ticket.tenant.phone,
    template: templateNames().maintenanceUpdate,
    language: ticket.tenant.language ?? "en",
    params: [ticket.tenant.name.split(" ")[0], message.slice(0, 900)],
  });
}

function clean(value: FormDataEntryValue | null, max = 500): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Assign a ticket to an internal caretaker or an external fixer. */
export async function assignMaintenance(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireActor();
  const { owner, role, staff } = actor;
  const staffId = clean(fd.get("staffId"), 100) || null;
  const vendorName = clean(fd.get("vendorName"), 120) || null;
  const vendorPhone = clean(fd.get("vendorPhone"), 30).replace(/\\D/g, "") || null;
  const scheduledRaw = clean(fd.get("scheduledAt"), 40);
  const estimatedRaw = clean(fd.get("estimatedCost"), 20);
  const estimatedCost = estimatedRaw ? Number(estimatedRaw) : null;
  if ((!staffId && !vendorName) || (staffId && vendorName)) return { error: "Choose one internal staff member or one external fixer." };
  if (estimatedCost !== null && (!Number.isInteger(estimatedCost) || estimatedCost < 0 || estimatedCost > 10000000)) return { error: "Enter a valid estimated cost." };
  if (staffId) {
    const valid = await db.staff.findFirst({ where: { id: staffId, ownerId: owner.id, active: true }, select: { id: true } });
    if (!valid) return { error: "That staff member is no longer active." };
  }
  const ticket = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, title: true, approvalStatus: true } });
  if (!ticket) return { error: "Ticket not found." };
  // A caretaker cannot re-submit a cheaper estimate to get past an approval the owner has not given yet.
  if (role === "STAFF" && ticket.approvalStatus === "PENDING") return { error: "This ticket is waiting for the owner's approval." };
  const needsApproval = role === "STAFF" && estimatedCost !== null && estimatedCost > owner.maintenanceApprovalLimit;
  const token = vendorName ? randomBytes(24).toString("hex") : null;
  await db.complaint.update({ where: { id }, data: {
    assignedStaffId: staffId,
    assignedVendorName: vendorName,
    assignedVendorPhone: vendorPhone,
    scheduledAt: scheduledRaw ? new Date(scheduledRaw) : null,
    estimatedCost,
    fixerAccessToken: token,
    status: needsApproval ? "ACKNOWLEDGED" : (scheduledRaw ? "SCHEDULED" : "ASSIGNED"),
    approvalStatus: needsApproval ? "PENDING" : "NOT_REQUIRED",
  }});
  await db.maintenanceUpdate.create({ data: {
    complaintId: id, authorName: staff?.name ?? owner.name, authorRole: role,
    message: needsApproval ? `Assignment proposed; owner approval required because estimated cost exceeds ₹${owner.maintenanceApprovalLimit}.` : `Assigned to ${staffId ? "internal staff" : vendorName}.`,
    status: needsApproval ? "ACKNOWLEDGED" : (scheduledRaw ? "SCHEDULED" : "ASSIGNED"),
    tenantVisible: true,
  }});
  await notifyMaintenanceTenant(id, needsApproval ? "Your maintenance request is being reviewed by the PG owner." : "A fixer has been assigned to your maintenance request.");
  revalidatePath("/", "layout");
  return { ok: needsApproval ? "Assignment saved. Owner approval is required before work starts." : "Fixer assigned and work order created.", at: Date.now() };
}

/** Owner approval for a caretaker's above-threshold estimate. */
export async function approveMaintenanceCost(id: string): Promise<void> {
  const owner = await requireOwner();
  const ticket = await db.complaint.findFirst({ where: { id, ownerId: owner.id, approvalStatus: "PENDING" } });
  if (!ticket) return;
  await db.complaint.update({ where: { id }, data: { approvalStatus: "APPROVED", status: ticket.scheduledAt ? "SCHEDULED" : "ASSIGNED" } });
  await db.maintenanceUpdate.create({ data: { complaintId: id, authorName: owner.name, authorRole: "OWNER", message: "Owner approved the estimated maintenance cost.", status: ticket.scheduledAt ? "SCHEDULED" : "ASSIGNED" } });
  revalidatePath("/", "layout");
}

/** Add a work update and optionally move the ticket forward. */
export async function addMaintenanceUpdate(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireActor();
  const message = clean(fd.get("message"), 1000);
  const status = clean(fd.get("status"), 30) || null;
  const tenantVisible = fd.get("tenantVisible") === "on";
  if (!message) return { error: "Add a short progress note." };
  if (status && !STATUSES.includes(status)) return { error: "Invalid ticket status." };
  // Resolved only by the tenant's confirmation (or the owner's own status control), never by a progress note.
  if (status === "RESOLVED") return { error: "A ticket is resolved when the tenant confirms the repair." };
  const ticket = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { id: true } });
  if (!ticket) return { error: "Ticket not found." };
  await db.maintenanceUpdate.create({ data: { complaintId: id, authorName: staff?.name ?? owner.name, authorRole: role, message, status, tenantVisible } });
  if (status) await db.complaint.update({ where: { id }, data: {
    status,
    ...(status === "COMPLETED" ? { completedAt: new Date(), completionNote: message } : {}),
    ...(status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
    ...(status === "REOPENED" ? { resolvedAt: null } : {}),
  }});
  if (tenantVisible || status === "COMPLETED" || status === "RESOLVED") await notifyMaintenanceTenant(id, message, status === "COMPLETED" || status === "RESOLVED");
  revalidatePath("/", "layout");
  return { ok: "Update recorded.", at: Date.now() };
}

/** Record a caretaker's verification, cost and completion evidence note. */
export async function verifyMaintenanceCompletion(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, role, staff } = await requireActor();
  const note = clean(fd.get("completionNote"), 1000);
  const costRaw = clean(fd.get("actualCost"), 20);
  const actualCost = costRaw ? Number(costRaw) : null;
  if (!note) return { error: "Add a completion note before verification." };
  if (actualCost !== null && (!Number.isInteger(actualCost) || actualCost < 0)) return { error: "Enter a valid actual cost." };
  const ticket = await db.complaint.findFirst({ where: { id, ownerId: owner.id, status: "COMPLETED" }, select: { id: true } });
  if (!ticket) return { error: "Only completed work can be verified." };
  await db.complaint.update({ where: { id }, data: { status: "COMPLETED", verifiedAt: new Date(), actualCost, completionNote: note } });
  await db.maintenanceUpdate.create({ data: { complaintId: id, authorName: staff?.name ?? owner.name, authorRole: role, message: `Caretaker verified the completed work: ${note}${actualCost === null ? "" : ` · Actual cost ₹${actualCost}`}`, status: "COMPLETED", tenantVisible: true } });
  await notifyMaintenanceTenant(id, "The PG caretaker verified the repair. Please confirm whether the issue is fixed in My PG.", true);
  revalidatePath("/", "layout");
  return { ok: "Work verified and ticket resolved.", at: Date.now() };
}

/** Tenant confirmation or reopen, authenticated by the existing private My PG token. */
export async function tenantConfirmMaintenance(token: string, ticketId: string, fixed: boolean): Promise<void> {
  if (!/^[a-f0-9]{32}$/.test(token)) return;
  const tenant = await db.tenant.findUnique({ where: { payToken: token }, select: { id: true, name: true } });
  if (!tenant) return;
  const ticket = await db.complaint.findFirst({ where: { id: ticketId, tenantId: tenant.id, status: "COMPLETED", verifiedAt: { not: null } }, select: { id: true } });
  if (!ticket) return;
  const status = fixed ? "RESOLVED" : "REOPENED";
  await db.complaint.update({ where: { id: ticketId }, data: { status, resolvedAt: fixed ? new Date() : null } });
  await db.maintenanceUpdate.create({ data: { complaintId: ticketId, authorName: tenant.name, authorRole: "TENANT", message: fixed ? "Tenant confirmed the issue is fixed." : "Tenant reported that the issue is still not fixed.", status, tenantVisible: true } });
  revalidatePath("/", "layout");
}

/** Tenant chooses whether to see every progress update or only the final resolution. */
export async function setTenantMaintenancePreference(token: string, ticketId: string, preference: string): Promise<void> {
  if (!/^[a-f0-9]{32}$/.test(token) || !["ALL_UPDATES", "RESOLUTION_ONLY"].includes(preference)) return;
  const tenant = await db.tenant.findUnique({ where: { payToken: token }, select: { id: true } });
  if (!tenant) return;
  await db.complaint.updateMany({ where: { id: ticketId, tenantId: tenant.id }, data: { notificationPreference: preference } });
  revalidatePath("/", "layout");
}


/** External fixer portal: bearer token is random, unguessable, scoped to one ticket. */
export async function externalFixerUpdate(token: string, _: FormState, fd: FormData): Promise<FormState> {
  if (!/^[a-f0-9]{48}$/.test(token)) return { error: "This work-order link is invalid." };
  const ticket = await db.complaint.findFirst({ where: { fixerAccessToken: token }, select: { id: true, ownerId: true, assignedVendorName: true, status: true, approvalStatus: true } });
  if (!ticket) return { error: "This work-order link has expired." };
  // Work does not start before the owner approves a high estimate, and a closed ticket is not reopened by a fixer.
  if (ticket.approvalStatus === "PENDING") return { error: "This job is waiting for the owner's approval." };
  if (ticket.status === "RESOLVED") return { error: "This job is already closed." };
  const message = clean(fd.get("message"), 1000);
  const status = clean(fd.get("status"), 30);
  if (!message) return { error: "Add a progress note." };
  const allowed = ["ASSIGNED", "SCHEDULED", "IN_PROGRESS", "ON_HOLD", "COMPLETED"];
  if (!allowed.includes(status)) return { error: "Choose a valid work status." };
  await db.maintenanceUpdate.create({ data: { complaintId: ticket.id, authorName: ticket.assignedVendorName ?? "Fixer", authorRole: "FIXER", message, status, tenantVisible: true } });
  await db.complaint.update({ where: { id: ticket.id }, data: { status, ...(status === "COMPLETED" ? { completedAt: new Date(), completionNote: message } : {}) } });
  await notifyMaintenanceTenant(ticket.id, message, status === "COMPLETED");
  revalidatePath("/", "layout");
  return { ok: "Progress sent to the PG caretaker.", at: Date.now() };
}
