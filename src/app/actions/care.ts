"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor, requireOwner } from "@/lib/auth";
import { int, optStr, str } from "@/lib/forms";
import { parseDateInput } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { normalizeBill } from "@/lib/image-hash";
import { asCareKind } from "@/lib/care-rules";
import { attachBill, changeCareType, saveCare, undoCare, type SaveInput } from "@/lib/care";
import type { FormState } from "@/components/action-form";

const done = () => revalidatePath("/", "layout");
const MAX_BASE64 = 3_500_000;

async function photoFrom(fd: FormData) {
  const b64 = str(fd, "photo");
  if (!b64 || b64.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return null;
  return normalizeBill(Buffer.from(b64, "base64"));
}

/** The fields shared by "Add photo" and "Change type". */
function fields(fd: FormData): Omit<SaveInput, "actor" | "source"> | null {
  const kind = asCareKind(str(fd, "kind"));
  if (!kind) return null;
  const field = str(fd, "assetField") === "warrantyUntil" ? "warrantyUntil" : "amcUntil";
  return {
    kind,
    checklistId: optStr(fd, "checklistId"),
    tickAll: fd.get("tickAll") === "on",
    jobId: optStr(fd, "jobId"),
    amount: int(fd, "amount"),
    vendor: optStr(fd, "vendor")?.slice(0, 120) ?? null,
    addExpense: fd.get("addExpense") === "on",
    isBill: fd.get("isBill") === "on",
    nextDate: parseDateInput(str(fd, "nextDate")),
    billDate: parseDateInput(str(fd, "billDate")),
    category: optStr(fd, "category"),
    title: optStr(fd, "title")?.slice(0, 200) ?? null,
    note: optStr(fd, "note")?.slice(0, 300) ?? null,
    assetId: optStr(fd, "assetId"),
    assetField: field,
    assetDate: parseDateInput(str(fd, "assetDate")),
  };
}

const errText = async (e: "gone" | "amount" | "title") => {
  const { t } = await getT();
  return e === "amount" ? t("clErrAmount") : e === "title" ? t("clErrTitle") : t("clErrPick");
};

/** Owner or caretaker: save a photo (or just a note) as housekeeping, a service, an expense, a problem or an equipment date. */
export async function addCareEntry(_: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  const f = fields(fd);
  if (!f) return { error: t("clErrPick") };
  const photo = await photoFrom(fd);
  const saved = await saveCare({ ...f, actor: { ownerId: owner.id, staffId: staff?.id ?? null, byName: staff?.name ?? owner.name }, source: "PORTAL", photo });
  if ("error" in saved) return { error: await errText(saved.error) };
  done();
  return { ok: saved.reused ? `${t("clSaved")} ${t("clReusedNote")}` : t("clSaved"), at: Date.now() };
}

/** Owner: this entry is really something else. The old records are undone and the new ones made. */
export async function changeCareEntry(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const { t } = await getT();
  const f = fields(fd);
  if (!f) return { error: t("clErrPick") };
  const saved = await changeCareType(owner.id, id, f);
  if ("error" in saved) return { error: await errText(saved.error) };
  done();
  return { ok: t("clChanged"), at: Date.now() };
}

/** Owner: fine without a bill (stops the reminders). */
export async function okWithoutBill(id: string) {
  const owner = await requireOwner();
  await db.careEntry.updateMany({ where: { id, ownerId: owner.id, billState: { in: ["NEEDED", "NOT_GIVEN"] } }, data: { billState: "OK" } });
  done();
  return { ok: "ok" };
}

/** Owner: ask the caretaker for a photo of this (goes in their next morning list). */
export async function askForPhoto(id: string) {
  const owner = await requireOwner();
  await db.careEntry.updateMany({ where: { id, ownerId: owner.id, staffId: { not: null } }, data: { photoAsked: true } });
  done();
  return { ok: "ok" };
}

/** Owner: remove an entry and what it made (expense, service history, dates, complaint). */
export async function deleteCareEntry(id: string) {
  const owner = await requireOwner();
  await undoCare(owner.id, id);
  done();
  return { ok: "ok" };
}

/** Owner or caretaker: the bill for an entry saved without one. */
export async function addBillToEntry(id: string, base64: string): Promise<{ ok?: string; error?: string }> {
  const { owner } = await requireActor();
  const { t } = await getT();
  if (!base64 || base64.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) return { error: t("clErrPhoto") };
  const img = await normalizeBill(Buffer.from(base64, "base64"));
  if (!img) return { error: t("clErrPhoto") };
  const r = await attachBill(owner.id, id, img);
  if (!r) return { error: t("clErrPick") };
  done();
  return { ok: t("clBillAdded") };
}

/** Owner: the WhatsApp morning list and evening report on or off. */
export async function setCarePrefs(_: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireOwner();
  const { t } = await getT();
  await db.owner.update({ where: { id: owner.id }, data: { careMorning: fd.get("careMorning") === "on", careReport: fd.get("careReport") === "on", liveAlerts: fd.get("liveAlerts") === "on" } });
  done();
  return { ok: t("clPrefsSaved"), at: Date.now() };
}
