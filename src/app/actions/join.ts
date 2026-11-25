"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { str } from "@/lib/forms";
import { cleanJoin, phoneKey } from "@/lib/join";
import { tooMany } from "@/lib/throttle";
import { idFromForm } from "@/lib/id-proof";
import { getT } from "@/lib/i18n/server";
import { checkExistingStay, type ExistingStay } from "@/lib/join-existing";
import { today } from "@/lib/dates";
import type { FormState } from "@/components/action-form";

/** Public: submitted from the Join page (property QR or WhatsApp link). No login. */
export async function submitJoin(propertyId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  // Honeypot: real people never fill the hidden "website" field.
  if (str(fd, "website")) return { ok: t("joinThanks"), at: Date.now() };
  if (await tooMany("join", 6, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  const c = cleanJoin({
    name: str(fd, "name"),
    phone: str(fd, "phone"),
    email: str(fd, "email"),
    occupation: str(fd, "occupation"),
    gender: str(fd, "gender"),
    emergencyName: str(fd, "emergencyName"),
    emergencyPhone: str(fd, "emergencyPhone"),
    permanentAddress: str(fd, "permanentAddress"),
    language: str(fd, "language"),
  });
  if ("error" in c) return { error: t(c.error) };
  if (str(fd, "confirm") !== "yes") return { error: t("errJoinConfirm") };
  // The rent agreement must have been read to the end and accepted in the form.
  if (str(fd, "agree") !== "yes") return { error: t("errJoinAgree") };
  const property = await db.property.findUnique({ where: { id: propertyId }, select: { id: true, ownerId: true, owner: { select: { noticeDays: true } } } });
  if (!property) return { error: t("errBadLink") };
  // ID proof: a photo is required; its type and number are read from it, never typed. A photo whose number cannot be read
  // (or an Aadhaar number that fails its check) is sent back for a clearer one.
  const id = await idFromForm(fd);
  if (!id) return { error: t("errIdPhoto") };
  if ("error" in id) return { error: t("idBadPhoto") };
  if (id.status === "unsupported") return { error: t("idTypeNotAccepted") };
  if (id.status === "unreadable") return { error: t("idUnreadable") };
  // "I already live here": the bed, since when, and the rent and deposit they say they pay. The owner checks these against the PG's own register.
  let stay: ExistingStay | null = null;
  if (str(fd, "kind") === "existing") {
    const free = await db.bed.findMany({ where: { room: { propertyId: property.id }, tenants: { none: { status: { in: ["ACTIVE", "NOTICE"] } } } }, select: { id: true } });
    const r = checkExistingStay({ bedId: str(fd, "bedId"), moveIn: str(fd, "moveInDate"), rent: str(fd, "claimedRent"), deposit: str(fd, "claimedDeposit") }, new Set(free.map((b) => b.id)), today());
    if ("error" in r) return { error: t(r.error) };
    stay = r.value;
  }
  const stayData = stay ? { existing: true, ...stay } : { existing: false, bedId: null, moveInDate: null, claimedRent: null, claimedDeposit: null };
  const idData = { idType: id.type, idNumber: id.number, idPhoto: id.photo, idPhotoMime: id.mime, agreementAt: new Date(), agreementDays: property.owner.noticeDays };

  const key = phoneKey(c.value.phone);
  const staying = await db.tenant.findMany({
    where: { ownerId: property.ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
    select: { phone: true },
  });
  if (staying.some((s) => phoneKey(s.phone) === key)) return { error: t("errJoinAlready") };

  const pending = await db.joinRequest.findMany({
    where: { ownerId: property.ownerId, status: "PENDING" },
    select: { id: true, phone: true },
  });
  if (pending.length >= 200) return { error: t("errContactOwner") };
  const same = pending.find((p) => phoneKey(p.phone) === key);
  if (same) {
    // Same person filling it twice: keep the latest answers, don't make a second entry.
    await db.joinRequest.update({ where: { id: same.id }, data: { ...c.value, ...idData, ...stayData, propertyId: property.id } });
  } else {
    await db.joinRequest.create({ data: { ...c.value, ...idData, ...stayData, ownerId: property.ownerId, propertyId: property.id } });
  }
  revalidatePath("/", "layout");
  return { ok: t("joinThanks"), at: Date.now() };
}

export async function rejectJoin(id: string): Promise<void> {
  const owner = await requireCap("tenants.manage");
  await db.joinRequest.updateMany({ where: { id, ownerId: owner.id, status: "PENDING" }, data: { status: "REJECTED" } });
  revalidatePath("/", "layout");
}
