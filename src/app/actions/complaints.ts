"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor, requireOwner } from "@/lib/auth";
import { optStr, str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import type { FormState } from "@/components/action-form";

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
    if (audioFile.size > 6 * 1024 * 1024 || !allowed.includes(audioFile.type)) return { error: t("mtErrAudio") };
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

export async function deleteComplaint(id: string): Promise<void> {
  const owner = await requireOwner();
  await db.complaint.deleteMany({ where: { id, ownerId: owner.id } });
  revalidatePath("/", "layout");
}
