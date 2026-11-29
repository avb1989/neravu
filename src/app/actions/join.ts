"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { propertyReady } from "@/lib/property-ready";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { int, str } from "@/lib/forms";
import { cleanJoin, phoneKey } from "@/lib/join";
import { joinEmailProven } from "@/lib/join-email-proof";
import { tooMany, tooManyKey } from "@/lib/throttle";
import { idFromForm } from "@/lib/id-proof";
import { getT } from "@/lib/i18n/server";
import { checkExistingStay, type ExistingStay } from "@/lib/join-existing";
import { today } from "@/lib/dates";
import type { FormState } from "@/components/action-form";

/** Public: submitted from the Join page (property QR or WhatsApp link). No login. */
/** `stay` is true on the link for people who already live here (and false on the everyday link for new tenants): it decides which kind of form this is, never the form itself. */
export async function submitJoin(propertyId: string, stay: boolean, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  // Honeypot: real people never fill the hidden "website" field.
  if (str(fd, "website")) return { ok: t("joinThanks"), at: Date.now() };
  // The everyday link is for one person at a time. The link for people who already live here is shared with a whole PG, often over the PG's own
  // Wi-Fi (one address for everyone), so it allows many forms from one address and keeps a ceiling per PG instead.
  if (stay) {
    if (await tooMany(`join-stay:${propertyId.slice(0, 40)}`, 80, 15 * 60 * 1000) || tooManyKey(`join-stay-all:${propertyId.slice(0, 40)}`, 250, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  } else if (await tooMany("join", 6, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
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
  // The email must have been proven with the emailed code in this form (the Verify button); the proof is signed and tied to this PG and this email.
  if (!joinEmailProven(str(fd, "emailProof"), propertyId, c.value.email)) return { error: t("errJoinEmailVerify") };
  if (str(fd, "confirm") !== "yes") return { error: t("errJoinConfirm") };
  // The rent agreement must have been read to the end and accepted in the form.
  if (str(fd, "agree") !== "yes") return { error: t("errJoinAgree") };
  const property = await db.property.findUnique({ where: { id: propertyId }, select: { id: true, ownerId: true, advance: true, refundableDeposit: true, owner: { select: { noticeDays: true } } } });
  if (!property) return { error: t("errBadLink") };
  // ID proof: a photo is required; its type and number are read from it, never typed. A photo whose number cannot be read
  // (or an Aadhaar number that fails its check) is sent back for a clearer one.
  const id = await idFromForm(fd);
  if (!id) return { error: t("errIdPhoto") };
  if ("error" in id) return { error: t("idBadPhoto") };
  if (id.status === "unsupported") return { error: t("idTypeNotAccepted") };
  if (id.status === "unreadable") return { error: t("idUnreadable") };
  // "I already live here": the bed, since when, and the rent and deposit they say they pay. The owner checks these against the PG's own register.
  let claim: ExistingStay | null = null;
  if (stay) {
    if (!(await propertyReady(property.id)).ready) return { error: t("joinNotReady") };
    // A bed can be claimed by one person: not one that someone is recorded in, and not one another waiting request has already chosen (the same person may change their own choice).
    const [free, claimed] = await Promise.all([
      db.bed.findMany({ where: { room: { propertyId: property.id }, tenants: { none: { status: { in: ["ACTIVE", "NOTICE"] } } } }, select: { id: true } }),
      db.joinRequest.findMany({ where: { propertyId: property.id, status: "PENDING", existing: true, bedId: { not: null } }, select: { bedId: true, phone: true } }),
    ]);
    const mine = phoneKey(c.value.phone);
    const taken = new Set(claimed.filter((x) => phoneKey(x.phone) !== mine).map((x) => x.bedId!));
    const bedId = str(fd, "bedId");
    if (taken.has(bedId)) return { error: t("errJoinBedClaimed") };
    // The rent and the deposit come from the PG's register (the room's rent, and what the PG holds as deposit) whenever the PG has set them, so a person
    // who already lives here cannot change those. Only a figure the PG has not set is taken from the form. The refundable part is what Neravu holds; with only an advance set, that.
    const room = await db.bed.findFirst({ where: { id: bedId, room: { propertyId: property.id } }, select: { room: { select: { rent: true, advance: true, refundable: true } } } });
    const register = { rent: room?.room.rent ?? null, advance: room?.room.advance ?? property.advance ?? null, refundable: room?.room.refundable ?? property.refundableDeposit ?? null };
    const r = checkExistingStay({ bedId, moveIn: str(fd, "moveInDate"), rent: int(fd, "claimedRent"), advance: int(fd, "advance"), refundable: int(fd, "refundable") }, new Set(free.map((b) => b.id).filter((id) => !taken.has(id))), today(), register);
    if ("error" in r) return { error: t(r.error) };
    claim = r.value;
  }
  const stayData = claim ? { existing: true, ...claim } : { existing: false, bedId: null, moveInDate: null, claimedRent: null, claimedDeposit: null };
  const idData = { idType: id.type, idNumber: id.number, idPhoto: id.photo, idPhotoMime: id.mime, agreementAt: new Date(), agreementDays: property.owner.noticeDays };

  const key = phoneKey(c.value.phone);
  const staying = await db.tenant.findMany({
    where: { ownerId: property.ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
    select: { phone: true },
  });
  if (staying.some((s) => phoneKey(s.phone) === key)) return { error: t("errJoinAlready") };

  const pending = await db.joinRequest.findMany({
    where: { ownerId: property.ownerId, status: "PENDING" },
    select: { id: true, phone: true, payToken: true },
  });
  if (pending.length >= 200) return { error: t("errContactOwner") };
  const same = pending.find((p) => phoneKey(p.phone) === key);
  // Someone who already lives here gets their My PG link at once (a waiting page until the owner adds them); the same person sending again keeps it.
  const payToken = claim ? (same?.payToken ?? randomBytes(16).toString("hex")) : null;
  try {
    if (same) {
      // Same person filling it twice: keep the latest answers, don't make a second entry.
      await db.joinRequest.update({ where: { id: same.id }, data: { ...c.value, ...idData, ...stayData, ...(payToken ? { payToken } : {}), propertyId: property.id } });
    } else {
      await db.joinRequest.create({ data: { ...c.value, ...idData, ...stayData, ...(payToken ? { payToken } : {}), ownerId: property.ownerId, propertyId: property.id } });
    }
  } catch (e) {
    // Two people chose the same bed at the same moment: the database lets only one through.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: t("errJoinBedClaimed") };
    throw e;
  }
  revalidatePath("/", "layout");
  if (payToken) redirect(`/pay/${payToken}`);
  return { ok: t("joinThanks"), at: Date.now() };
}

export async function rejectJoin(id: string): Promise<void> {
  const owner = await requireCap("tenants.manage");
  await db.joinRequest.updateMany({ where: { id, ownerId: owner.id, status: "PENDING" }, data: { status: "REJECTED" } });
  revalidatePath("/", "layout");
}
