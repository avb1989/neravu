"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCapActor, requireOwner } from "@/lib/auth";
import { reconcilePayments } from "@/lib/reconcile";
import { grantableBy, isStaffRole, joinRoles, parseRoles, type StaffRole } from "@/lib/permissions";
import { str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import { normPhone } from "@/lib/phone";
import { phoneTaken } from "@/lib/phone-taken";
import type { FormState } from "@/components/action-form";

const MIN_PW = 6;

/** The owner may give any role; a manager or co-owner may only add caretakers. */
function chosenRoles(fd: FormData, ownerSigned: boolean): StaffRole[] {
  const asked = fd.getAll("roles").map(String).filter(isStaffRole);
  const ok = grantableBy(ownerSigned);
  const roles = asked.filter((r) => ok.includes(r));
  return roles.length ? roles : ["CARETAKER"];
}

export async function addStaff(_: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireCapActor("staff.manage");
  const owner = actor.owner;
  const roles = chosenRoles(fd, actor.role === "OWNER");
  const { t } = await getT();
  const name = str(fd, "name").slice(0, 80);
  const phone = normPhone(str(fd, "phone"));
  const whatsappPhoneInput = str(fd, "whatsappPhone");
  const whatsappPhone = whatsappPhoneInput ? normPhone(whatsappPhoneInput) : null;
  const languageInput = str(fd, "language");
  const language = ["en", "kn", "te", "hi"].includes(languageInput) ? languageInput : "en";
  const password = String(fd.get("password") ?? "");
  if (name.length < 2) return { error: t("errStaffName") };
  if (!phone) return { error: t("errStaffPhone") };
  if (whatsappPhoneInput && !whatsappPhone) return { error: t("errStaffWa") };
  if (password.length < MIN_PW) return { error: t("errStaffPassword") };
  if (await phoneTaken(phone, {}, "staff")) return { error: t("errStaffPhoneTaken") };
  await db.staff.create({ data: { ownerId: owner.id, name, phone, whatsappPhone, language, roles: joinRoles(roles), passwordHash: await bcrypt.hash(password, 10) } });
  revalidatePath("/staff");
  return { ok: t("staffAdded"), at: Date.now() };
}

async function ownedStaff(ownerId: string, id: string) {
  return db.staff.findFirst({ where: { id, ownerId }, select: { id: true, roles: true } });
}

/** A manager or co-owner looks after caretakers only; people with other roles are the owner's to manage. */
const mayTouch = (ownerSigned: boolean, roles: string) => ownerSigned || parseRoles(roles).every((r) => r === "CARETAKER");

/**
 * Change a caretaker's details: name, calling number (their sign-in), WhatsApp number and language. The owner can change anyone on the staff list;
 * a manager or co-owner only caretakers. Roles, the password and switching off stay where they are.
 */
export async function updateStaff(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const actor = await requireCapActor("staff.manage");
  const owner = actor.owner;
  const { t } = await getT();
  const target = await ownedStaff(owner.id, id);
  if (!target || !mayTouch(actor.role === "OWNER", target.roles)) return { error: t("errStaffName") };
  const name = str(fd, "name").slice(0, 80);
  const phone = normPhone(str(fd, "phone"));
  const waInput = str(fd, "whatsappPhone");
  const whatsappPhone = waInput ? normPhone(waInput) : null;
  const languageInput = str(fd, "language");
  const language = ["en", "kn", "te", "hi"].includes(languageInput) ? languageInput : "en";
  if (name.length < 2) return { error: t("errStaffName") };
  if (!phone) return { error: t("errStaffPhone") };
  if (waInput && !whatsappPhone) return { error: t("errStaffWa") };
  if (await phoneTaken(phone, { staffId: id }, "staff")) return { error: t("errStaffPhoneTaken") };
  await db.staff.update({ where: { id }, data: { name, phone, whatsappPhone, language } });
  revalidatePath("/", "layout");
  return { ok: t("staffEdited"), at: Date.now() };
}

export async function setStaffRoles(id: string, roles: string[]): Promise<{ ok?: string; error?: string }> {
  const owner = await requireOwner();
  const { t } = await getT();
  if (!(await ownedStaff(owner.id, id))) return { error: t("errStaffName") };
  const next = roles.filter(isStaffRole);
  await db.staff.update({ where: { id }, data: { roles: joinRoles(next) } });
  revalidatePath("/", "layout");
  return { ok: t("staffRolesSaved") };
}

export async function setStaffActive(id: string, active: boolean): Promise<void> {
  const actor = await requireCapActor("staff.manage");
  const owner = actor.owner;
  const target = await ownedStaff(owner.id, id);
  if (!target || !mayTouch(actor.role === "OWNER", target.roles)) return;
  await db.staff.update({ where: { id }, data: { active } });
  revalidatePath("/staff");
}

export async function resetStaffPassword(id: string, password: string): Promise<{ ok?: string; error?: string }> {
  const actor = await requireCapActor("staff.manage");
  const owner = actor.owner;
  const { t } = await getT();
  const target = await ownedStaff(owner.id, id);
  if (!target || !mayTouch(actor.role === "OWNER", target.roles)) return { error: t("errStaffName") };
  if (password.length < MIN_PW) return { error: t("errStaffPassword") };
  await db.staff.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10), passwordChangedAt: new Date() } });
  revalidatePath("/staff");
  return { ok: t("staffPwChanged") };
}

export async function deleteStaff(id: string): Promise<void> {
  const owner = await requireOwner();
  if (!(await ownedStaff(owner.id, id))) return;
  await db.staff.delete({ where: { id } });
  revalidatePath("/staff");
}

/**
 * The owner confirms they got a caretaker's cash. Only payments recorded up to the moment the
 * owner saw the amount are marked, so cash collected after that stays pending.
 */
export async function confirmCashHandover(staffId: string, upTo: string): Promise<void> {
  const owner = await requireOwner();
  const until = new Date(upTo);
  if (Number.isNaN(until.getTime())) return;
  const where = {
    recordedByStaffId: staffId,
    method: "CASH",
    handedOverAt: null,
    createdAt: { lte: until },
    tenant: { ownerId: owner.id },
  };
  const ids = (await db.payment.findMany({ where, select: { id: true } })).map((p) => p.id);
  await db.payment.updateMany({ where, data: { handedOverAt: new Date() } });
  // The cash is in the owner's hands: those payments are reconciled, and their receipts can go.
  await reconcilePayments(ids, "cash handover");
  revalidatePath("/", "layout");
}
