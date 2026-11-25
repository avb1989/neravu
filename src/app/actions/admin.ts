"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { adminLog, checkAdminLogin, endAdminSession, requireAdmin, startAdminSession } from "@/lib/admin-auth";
import { isStage } from "@/lib/admin-stats";
import { clientIp, noteHit, overLimit } from "@/lib/throttle";
import type { FormState } from "@/components/action-form";

const clean = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** The admin sign-in. Wrong tries are counted per address; five in a quarter of an hour and it waits. */
export async function adminSignIn(_: FormState, fd: FormData): Promise<FormState> {
  const ip = await clientIp();
  const keys = [`admin-login-ip:${ip}`, "admin-login-all"];
  if (overLimit(keys[0], 5, 15 * 60 * 1000) || overLimit(keys[1], 30, 15 * 60 * 1000)) return { error: "Too many tries. Wait 15 minutes." };
  const ok = await checkAdminLogin(clean(fd.get("user"), 60), String(fd.get("password") ?? "").slice(0, 200));
  if (!ok) {
    keys.forEach(noteHit);
    await adminLog("login.failed");
    return { error: "Wrong user name or password." };
  }
  await startAdminSession();
  await adminLog("login");
  redirect("/admin");
}

export async function adminSignOut() {
  await endAdminSession();
  redirect("/admin/login");
}

/** Stage, who onboarded them and a private note. Nothing here is visible to the owner. */
export async function saveOwnerAdmin(id: string, _: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const stage = clean(fd.get("stage"), 20);
  const data = { adminStage: stage && isStage(stage) ? stage : null, onboardedBy: clean(fd.get("onboardedBy"), 80) || null, adminNote: clean(fd.get("note"), 2000) || null };
  const r = await db.owner.updateMany({ where: { id }, data });
  if (!r.count) return { error: "Owner not found." };
  await adminLog("owner.save", id, `stage=${data.adminStage ?? "-"} by=${data.onboardedBy ?? "-"}`);
  revalidatePath("/admin", "layout");
  return { ok: "Saved.", at: Date.now() };
}

/** Pause or resume an account. A paused account is signed out at once and cannot sign in (owner and caretakers). */
export async function setOwnerPaused(id: string, paused: boolean): Promise<void> {
  await requireAdmin();
  await db.owner.updateMany({ where: { id }, data: { blockedAt: paused ? new Date() : null } });
  await adminLog(paused ? "owner.pause" : "owner.resume", id);
  revalidatePath("/admin", "layout");
}

/** Approve a new sign-up: the owner can sign in from now on. */
export async function approveOwner(id: string): Promise<void> {
  await requireAdmin();
  await db.owner.updateMany({ where: { id }, data: { approvalStatus: "APPROVED", approvedAt: new Date() } });
  await adminLog("owner.approve", id);
  revalidatePath("/admin", "layout");
}

/** Do not approve a sign-up: the owner cannot sign in. It can be approved later from the owner's page. */
export async function rejectOwner(id: string): Promise<void> {
  await requireAdmin();
  await db.owner.updateMany({ where: { id }, data: { approvalStatus: "REJECTED", approvedAt: null } });
  await adminLog("owner.reject", id);
  revalidatePath("/admin", "layout");
}

const WORDS = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alike letters

/**
 * Give an owner a new temporary password (for the owner who lost theirs and has no email on file). It is shown once here and
 * every older sign-in of that owner stops working.
 */
export async function resetOwnerPassword(id: string): Promise<FormState> {
  await requireAdmin();
  const owner = await db.owner.findUnique({ where: { id }, select: { id: true } });
  if (!owner) return { error: "Owner not found." };
  const temp = Array.from({ length: 10 }, () => WORDS[randomInt(WORDS.length)]).join("");
  await db.owner.update({ where: { id }, data: { passwordHash: await bcrypt.hash(temp, 10), passwordChangedAt: new Date() } });
  await adminLog("owner.password_reset", id);
  return { ok: `Temporary password: ${temp}  (shown once; ask them to change it in Settings)`, at: Date.now() };
}
