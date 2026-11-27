"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor, requireCap } from "@/lib/auth";
import { optStr, str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import { addChecklistPhoto as saveChecklistPhoto, tickItems } from "@/lib/care";
import { normalizeBill } from "@/lib/image-hash";
import type { FormState } from "@/components/action-form";

const done = () => revalidatePath("/", "layout");

async function ownProperty(ownerId: string, id: string | null) {
  if (!id) return null;
  return (await db.property.findFirst({ where: { id, ownerId }, select: { id: true } }))?.id ?? undefined;
}

// ---------- Checklists ----------

/** Owner: their own checklist, items one per line. */
export async function addChecklist(_: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const title = str(fd, "title").slice(0, 80);
  if (!title) return { error: t("ckErrName") };
  const items = [...new Set(str(fd, "items").split(/\r?\n/).map((s) => s.trim().slice(0, 120)).filter(Boolean))].slice(0, 30);
  if (!items.length) return { error: t("ckErrItems") };
  const propertyId = await ownProperty(owner.id, optStr(fd, "propertyId"));
  if (propertyId === undefined) return { error: t("errPropertyNotFound") };
  await db.checklist.create({ data: { ownerId: owner.id, propertyId, title, frequency: str(fd, "frequency") === "WEEKLY" ? "WEEKLY" : "DAILY", items } });
  done();
  return { ok: t("ckAdded"), at: Date.now() };
}

/** Owner or caretaker: tick or untick one item for today (or this week). The time of each tick is kept. */
export async function tickChecklist(id: string, item: string, checked: boolean): Promise<{ ok?: string; error?: string }> {
  const { owner, staff } = await requireActor();
  const r = await tickItems({ ownerId: owner.id, staffId: staff?.id ?? null, byName: staff?.name ?? owner.name }, id, [item], checked, "PORTAL");
  if (!r) return { error: "gone" };
  done();
  return { ok: "ok" };
}

const MAX_PHOTO_BASE64 = 3_500_000;

/** Owner or caretaker: the photo that finishes a cleaning round, added right on the checklist. */
export async function addChecklistPhoto(id: string, base64: string): Promise<{ ok?: string; error?: string }> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  if (!base64 || base64.length > MAX_PHOTO_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) return { error: t("clErrPhoto") };
  const img = await normalizeBill(Buffer.from(base64, "base64"));
  if (!img) return { error: t("clErrPhoto") };
  const r = await saveChecklistPhoto({ ownerId: owner.id, staffId: staff?.id ?? null, byName: staff?.name ?? owner.name }, id, img);
  if (!r) return { error: "gone" };
  done();
  return { ok: t("ckPhotoDone") };
}

export async function deleteChecklist(id: string): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("rooms.manage");
  await db.checklist.deleteMany({ where: { id, ownerId: owner.id } });
  done();
  return { ok: "ok" };
}


