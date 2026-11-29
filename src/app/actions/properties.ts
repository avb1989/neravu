"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCap, requireOwner } from "@/lib/auth";
import { bedLabels } from "@/lib/format";
import { int, optStr, str } from "@/lib/forms";
import { z } from "zod";
import { getT } from "@/lib/i18n/server";
import type { TFn } from "@/lib/i18n";
import { MAX_BULK, validateDrafts, type RoomDraft } from "@/lib/room-gen";
import { readRoomsExcel, type PgFacts } from "@/lib/room-excel";
import { parseMapInput, placeFromCoords } from "@/lib/map-link";
import { isValidUpiId, parseUpiQr } from "@/lib/upi";
import type { FormState } from "@/components/action-form";

const OCCUPYING = { in: ["ACTIVE", "NOTICE"] };

async function ownedProperty(ownerId: string, id: string) {
  const p = await db.property.findFirst({ where: { id, ownerId } });
  if (!p) throw new Error("Property not found");
  return p;
}

async function ownedRoom(ownerId: string, id: string) {
  const r = await db.room.findFirst({ where: { id, property: { ownerId } }, include: { beds: true } });
  if (!r) throw new Error("Room not found");
  return r;
}

/** The place from the form: "use my current location" wins if it was tapped, else the pasted link or numbers. Nothing filled means no place. */
function placeFrom(fd: FormData, tr: TFn): { mapUrl: string | null; lat: number | null; lng: number | null } | { error: string } {
  const fromButton = placeFromCoords(fd.get("lat"), fd.get("lng"));
  if (fromButton) return { mapUrl: fromButton.url, lat: fromButton.lat, lng: fromButton.lng };
  const pasted = str(fd, "mapInput");
  if (!pasted) return { mapUrl: null, lat: null, lng: null };
  const place = parseMapInput(pasted);
  if (!place) return { error: tr("mapBad") };
  return { mapUrl: place.url, lat: place.lat, lng: place.lng };
}

export async function createProperty(_: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  const name = str(fd, "name");
  if (name.length < 2) return { error: tr("errPropertyName") };
  const place = placeFrom(fd, tr);
  if ("error" in place) return { error: place.error };
  const p = await db.property.create({
    data: { ownerId: owner.id, name, address: optStr(fd, "address"), city: optStr(fd, "city"), ...place },
  });
  redirect(`/properties/${p.id}`);
}

/** The advance a tenant pays on joining and the part that is refundable, from a form. Blank = not set. The refundable part cannot be more than the advance. */
function termsFrom(fd: FormData, tr: TFn): { advance: number | null; refundableDeposit: number | null } | { error: string } {
  const read = (key: string): number | null | "bad" => {
    if (str(fd, key) === "") return null;
    const n = int(fd, key);
    return n === null || n < 0 || n > 10_000_000 ? "bad" : n;
  };
  const advance = read("advance");
  const refundable = read("refundable");
  if (advance === "bad" || refundable === "bad") return { error: tr("errDeposit") };
  if (advance !== null && refundable !== null && refundable > advance) return { error: tr("errRefundMore") };
  return { advance, refundableDeposit: refundable };
}

/** Save the advance and the refundable part of a property (from its details, or from the Excel file), and the area when the property has no address yet. */
export async function savePropertyTerms(propertyId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  const property = await ownedProperty(owner.id, propertyId);
  const terms = termsFrom(fd, tr);
  if ("error" in terms) return { error: terms.error };
  const area = optStr(fd, "area");
  await db.property.update({ where: { id: propertyId }, data: { ...terms, ...(area && !property.address ? { address: area.slice(0, 200) } : {}) } });
  revalidatePath(`/properties/${propertyId}`);
  return { ok: tr("termsSaved"), at: Date.now() };
}

export async function updateProperty(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  await ownedProperty(owner.id, id);
  const name = str(fd, "name");
  if (name.length < 2) return { error: tr("errPropertyName") };
  const place = placeFrom(fd, tr);
  if ("error" in place) return { error: place.error };
  const terms = termsFrom(fd, tr);
  if ("error" in terms) return { error: terms.error };
  await db.property.update({
    where: { id },
    data: { name, address: optStr(fd, "address"), city: optStr(fd, "city"), ...place, ...terms },
  });
  revalidatePath(`/properties/${id}`);
  return { ok: tr("propertyUpdated"), at: Date.now() };
}

/**
 * Where rent for this property is paid: the owner's main UPI ID (nothing saved here), or this property's own UPI ID (or QR, when the owner takes
 * payment with a QR). Only the owner can change it, as with the main payment settings: it decides where tenants send money.
 */
export async function savePropertyUpi(propertyId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const owner = await requireOwner();
  await ownedProperty(owner.id, propertyId);
  if (str(fd, "own") !== "yes") {
    await db.property.update({ where: { id: propertyId }, data: { upiId: null, payQr: null } });
    revalidatePath("/", "layout");
    return { ok: t("pupSavedMain"), at: Date.now() };
  }
  // With a QR, the UPI ID is the one inside the QR (as in the main payment settings).
  const qr = owner.paymentMode === "QR" ? parseUpiQr(optStr(fd, "payQr") ?? "") : null;
  if (owner.paymentMode === "QR" && !qr) return { error: t("qrNeeded") };
  const upiId = qr ? qr.upiId : optStr(fd, "upiId");
  if (!upiId) return { error: t("upiNeeded") };
  if (!isValidUpiId(upiId)) return { error: t("upiInvalid") };
  await db.property.update({ where: { id: propertyId }, data: { upiId, payQr: qr ? qr.text : null } });
  revalidatePath("/", "layout");
  return { ok: t("pupSavedOwn"), at: Date.now() };
}

export async function deleteProperty(id: string, _: FormState): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  await ownedProperty(owner.id, id);
  const occupied = await db.tenant.count({ where: { propertyId: id, status: OCCUPYING } });
  if (occupied) return { error: tr("errPropertyHasTenants") };
  await db.property.delete({ where: { id } });
  redirect("/properties");
}

function roomInput(fd: FormData, tr: TFn) {
  const number = str(fd, "number");
  const sharing = int(fd, "sharing");
  const rent = int(fd, "rent");
  if (!number) return { error: tr("errRoomNumber") } as const;
  if (!sharing || sharing < 1 || sharing > 12) return { error: tr("errBedsRange") } as const;
  if (rent === null || rent < 0) return { error: tr("errRentPerBed") } as const;
  const g = str(fd, "gender");
  return { number, sharing, rent, floor: optStr(fd, "floor"), gender: g === "MALE" || g === "FEMALE" ? g : null } as const;
}

export async function createRoom(propertyId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  await ownedProperty(owner.id, propertyId);
  const input = roomInput(fd, tr);
  if ("error" in input) return { error: input.error };
  const clash = await db.room.findUnique({
    where: { propertyId_number: { propertyId, number: input.number } },
  });
  if (clash) return { error: tr("errRoomExists", { n: input.number }) };
  await db.room.create({
    data: {
      propertyId,
      number: input.number,
      floor: input.floor,
      sharing: input.sharing,
      rent: input.rent,
      gender: input.gender,
      beds: { create: bedLabels(input.sharing).map((label) => ({ label })) },
    },
  });
  revalidatePath(`/properties/${propertyId}`);
  return { ok: tr("roomAdded", { n: input.number, beds: input.sharing }), at: Date.now() };
}

export async function updateRoom(roomId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  const room = await ownedRoom(owner.id, roomId);
  const input = roomInput(fd, tr);
  if ("error" in input) return { error: input.error };
  if (input.number !== room.number) {
    const clash = await db.room.findUnique({
      where: { propertyId_number: { propertyId: room.propertyId, number: input.number } },
    });
    if (clash) return { error: tr("errRoomExists", { n: input.number }) };
  }

  const current = room.beds.length;
  if (input.sharing < current) {
    // Remove beds from the end, but only if they are vacant.
    const sorted = [...room.beds].sort((a, b) => a.label.localeCompare(b.label));
    const toRemove = sorted.slice(input.sharing);
    const busy = await db.tenant.count({
      where: { bedId: { in: toRemove.map((b) => b.id) }, status: OCCUPYING },
    });
    if (busy) return { error: tr("errBedsOccupied") };
    await db.bed.deleteMany({ where: { id: { in: toRemove.map((b) => b.id) } } });
  } else if (input.sharing > current) {
    const existing = new Set(room.beds.map((b) => b.label));
    const add = bedLabels(26).filter((l) => !existing.has(l)).slice(0, input.sharing - current);
    await db.bed.createMany({ data: add.map((label) => ({ roomId, label })) });
  }
  await db.room.update({
    where: { id: roomId },
    data: { number: input.number, floor: input.floor, sharing: input.sharing, rent: input.rent, gender: input.gender },
  });
  revalidatePath(`/properties/${room.propertyId}`);
  return { ok: tr("roomUpdated"), at: Date.now() };
}

export async function deleteRoom(roomId: string, _: FormState): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  const room = await ownedRoom(owner.id, roomId);
  const busy = await db.tenant.count({
    where: { bedId: { in: room.beds.map((b) => b.id) }, status: OCCUPYING },
  });
  if (busy) return { error: tr("errRoomHasTenants") };
  await db.room.delete({ where: { id: roomId } });
  revalidatePath(`/properties/${room.propertyId}`);
  return { ok: tr("roomDeleted"), at: Date.now() };
}

/** Read the rooms from an Excel (or CSV) file the owner chose. Nothing is saved: the form shows them to check and edit first. */
export async function readRoomsFile(propertyId: string, fd: FormData): Promise<{ rows?: RoomDraft[]; gender?: "MALE" | "FEMALE" | null; facts?: PgFacts; error?: string }> {
  const { t } = await getT();
  const owner = await requireCap("rooms.manage");
  await ownedProperty(owner.id, propertyId);
  const f = fd.get("file");
  if (!(f instanceof File) || f.size === 0) return { error: t("rxErrRead") };
  if (f.size > 2_000_000) return { error: t("rxErrBig") };
  const got = readRoomsExcel(Buffer.from(await f.arrayBuffer()));
  if ("error" in got) return { error: got.error === "tooMany" ? t("bulkTooMany") : got.error === "noHeader" ? t("rxErrCols") : got.error === "empty" ? t("rxErrEmpty") : t("rxErrRead") };
  return { rows: got.rows, gender: got.gender, facts: got.facts };
}

const bulkSchema = z
  .array(
    z.object({
      number: z.string(),
      floor: z.string().max(10).nullable(),
      sharing: z.number().int(),
      rent: z.number().int(),
      advance: z.number().int().min(0).max(10_000_000).nullish(),
      refundable: z.number().int().min(0).max(10_000_000).nullish(),
    }),
  )
  .max(MAX_BULK);

/** Add many rooms (with their beds) in one go. Everything is checked again here, and either all rooms are created or none. */
export async function createRoomsBulk(propertyId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  await ownedProperty(owner.id, propertyId);
  let raw: unknown;
  try {
    raw = JSON.parse(str(fd, "rows"));
  } catch {
    return { error: t("bulkFix") };
  }
  const parsed = bulkSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.data === undefined && Array.isArray(raw) && raw.length > MAX_BULK ? t("bulkTooMany") : t("bulkFix") };
  const existing = await db.room.findMany({ where: { propertyId }, select: { number: true } });
  const { rows, ok } = validateDrafts(parsed.data, existing.map((r) => r.number));
  if (!ok) return { error: t("bulkFix") };
  const bg = str(fd, "gender");
  const bulkGender = bg === "MALE" || bg === "FEMALE" ? bg : null;
  // What the Excel file said about the PG (advance, refundable part, area): saved with the rooms. A blank box never clears what is already saved.
  const terms = termsFrom(fd, t);
  if ("error" in terms) return { error: terms.error };
  const area = optStr(fd, "area");
  const property = await db.property.findUnique({ where: { id: propertyId }, select: { address: true } });
  const pgData = {
    ...(terms.advance !== null ? { advance: terms.advance } : {}),
    ...(terms.refundableDeposit !== null ? { refundableDeposit: terms.refundableDeposit } : {}),
    ...(area && !property?.address ? { address: area.slice(0, 200) } : {}),
  };
  await db.$transaction([
    ...(Object.keys(pgData).length ? [db.property.update({ where: { id: propertyId }, data: pgData })] : []),
    ...rows.map((r) => {
      // The room's own deposit and refund when the file gave them, else the PG-level figures from the file or the form. A refund is never more than the deposit.
      const advance = r.advance ?? terms.advance ?? null;
      const asked = r.refundable ?? terms.refundableDeposit ?? null;
      const refundable = asked !== null && advance !== null ? Math.min(asked, advance) : asked;
      return db.room.create({
        data: {
          propertyId,
          number: r.number,
          floor: r.floor?.trim() || null,
          sharing: r.sharing,
          rent: r.rent,
          advance,
          refundable,
          gender: bulkGender,
          beds: { create: bedLabels(r.sharing).map((label) => ({ label })) },
        },
      });
    }),
  ]);
  revalidatePath(`/properties/${propertyId}`);
  return { ok: t("bulkAdded", { rooms: rows.length, beds: rows.reduce((s, r) => s + r.sharing, 0) }), at: Date.now() };
}
