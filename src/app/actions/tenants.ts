"use server";

import { nextDueDate } from "@/lib/billing";
import { isLang } from "@/lib/i18n";
import { revalidatePath } from "next/cache";
import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { sendWelcome } from "@/lib/welcome";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import type { TFn } from "@/lib/i18n";
import { requireCap, requireCapActor } from "@/lib/auth";
import { noticeGate, recordEarlyLeave } from "@/lib/notice-check";
import { noteRoomGenderMismatch } from "@/lib/room-gender-check";
import { parseDateInput, today } from "@/lib/dates";
import { int, optStr, str } from "@/lib/forms";
import { openChargesOfTenant } from "@/lib/charge-pay-db";
import { reconciledNow } from "@/lib/reconcile";
import { syncRentCharges } from "@/lib/ledger";
import { CHARGE_TYPES, PAYMENT_METHODS, chargeLabel } from "@/lib/format";
import type { FormState } from "@/components/action-form";
import { tooMany } from "@/lib/throttle";
import { idFromForm } from "@/lib/id-proof";
import { asGender } from "@/components/gender-field";

const OCCUPYING = { in: ["ACTIVE", "NOTICE"] };

async function ownedTenant(ownerId: string, id: string) {
  const t = await db.tenant.findFirst({ where: { id, ownerId } });
  if (!t) throw new Error("Tenant not found");
  return t;
}

/** Returns the bed if it belongs to the owner and is free. */
async function vacantBed(ownerId: string, bedId: string, tr: TFn, exceptTenant?: string) {
  const bed = await db.bed.findFirst({
    where: { id: bedId, room: { property: { ownerId } } },
    include: { room: true },
  });
  if (!bed) return { error: tr("errChooseBed") } as const;
  const taken = await db.tenant.findFirst({
    where: { bedId, status: OCCUPYING, ...(exceptTenant ? { id: { not: exceptTenant } } : {}) },
  });
  if (taken) return { error: tr("errBedTaken", { name: taken.name }) } as const;
  return { bed } as const;
}

function profile(fd: FormData) {
  return {
    name: str(fd, "name"),
    phone: str(fd, "phone"),
    email: optStr(fd, "email"),
    occupation: optStr(fd, "occupation"),
    gender: asGender(str(fd, "gender")),
    emergencyName: optStr(fd, "emergencyName"),
    emergencyPhone: optStr(fd, "emergencyPhone"),
    permanentAddress: optStr(fd, "permanentAddress")?.slice(0, 300) ?? null,
    notes: optStr(fd, "notes"),
    language: isLang(str(fd, "language")) ? str(fd, "language") : null,
  };
}

function checkProfile(p: ReturnType<typeof profile>) {
  if (p.name.length < 2) return "Enter the tenant's name.";
  if (p.phone.replace(/\D/g, "").length < 10) return "Enter a valid mobile number.";
  return null;
}

export async function createTenant(_: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const { owner, staff } = await requireCapActor("tenants.manage");
  const p = profile(fd);
  const problem = checkProfile(p);
  if (problem) return { error: problem };
  if (!p.gender) return { error: tr("errJoinGender") };
  const result = await vacantBed(owner.id, str(fd, "bedId"), tr);
  if ("error" in result) return { error: result.error };
  const { bed } = result;

  const moveIn = parseDateInput(str(fd, "moveInDate"));
  if (!moveIn) return { error: tr("errMoveIn") };
  const rent = int(fd, "monthlyRent");
  if (rent === null || rent <= 0) return { error: tr("errMonthlyRent") };
  const deposit = int(fd, "deposit") ?? 0;
  if (deposit < 0) return { error: tr("errDeposit") };
  const dueDay = int(fd, "rentDueDay") ?? Math.min(moveIn.getUTCDate(), 28);
  if (dueDay < 1 || dueDay > 28) return { error: tr("errDueDay") };

  // ID proof: a new photo (number read from it), or the one the person sent with their Join form.
  const id = await idFromForm(fd);
  if (id && "error" in id) return { error: tr("idBadPhoto") };
  if (id && id.status === "unsupported") return { error: tr("idTypeNotAccepted") };
  if (id && id.status === "unreadable") return { error: tr("idUnreadable") };
  const joinId0 = str(fd, "joinId");
  const fromJoin = joinId0 ? await db.joinRequest.findFirst({ where: { id: joinId0, ownerId: owner.id }, select: { idType: true, idNumber: true, idPhoto: true, idPhotoMime: true, agreementAt: true, existing: true, payToken: true, leaveDate: true, leaveNote: true } }) : null;
  const idData = id
    ? { idType: id.type, idNumber: id.number, idPhoto: id.photo, idPhotoMime: id.mime }
    : fromJoin
      ? { idType: fromJoin.idType, idNumber: fromJoin.idNumber, idPhoto: fromJoin.idPhoto, idPhotoMime: fromJoin.idPhotoMime }
      : {};

  const existing = !!fromJoin?.existing;
  const tenant = await db.tenant.create({
    data: {
      ...p,
      ...idData,
      // They accepted the agreement on the Join form: keep when.
      ...(fromJoin?.agreementAt ? { agreementAcceptedAt: fromJoin.agreementAt } : {}),
      // The My PG link they already hold keeps working: it now opens their real page.
      ...(fromJoin?.payToken ? { payToken: fromJoin.payToken } : {}),
      ownerId: owner.id,
      propertyId: bed.room.propertyId,
      bedId: bed.id,
      monthlyRent: rent,
      deposit,
      rentDueDay: dueDay,
      moveInDate: moveIn,
      // Someone who already lives here (from their own Join form): the deposit is already with the owner, so none is billed, and rent is billed from
      // the next due date on, not for the months gone by.
      ...(existing ? { billFrom: nextDueDate({ moveIn, dueDay, asOf: today() }) } : {}),
      charges: deposit && !existing
        ? {
            create: {
              type: "DEPOSIT",
              period: null,
              description: "Security deposit",
              amount: deposit,
              dueDate: moveIn,
            },
          }
        : undefined,
    },
  });

  if (joinId0 && fromJoin) await db.complaint.updateMany({ where: { joinRequestId: joinId0, tenantId: null }, data: { tenantId: tenant.id } });
  if (fromJoin?.leaveDate) await db.tenantRequest.create({ data: { ownerId: owner.id, tenantId: tenant.id, kind: "NOTICE", date: fromJoin.leaveDate, note: fromJoin.leaveNote } });
  await noteRoomGenderMismatch(owner.id, tenant.id, tenant.gender, bed.id, staff?.name ?? owner.name);
  // Came from a Join request or a lead: close it so it leaves the waiting lists.
  const joinId = str(fd, "joinId");
  if (joinId) {
    await db.joinRequest.updateMany({
      where: { id: joinId, ownerId: owner.id, status: "PENDING" },
      data: { status: "APPROVED", tenantId: tenant.id },
    });
  }
  const leadId = str(fd, "leadId");
  if (leadId) await db.lead.updateMany({ where: { id: leadId, ownerId: owner.id }, data: { status: "WON" } });

  await syncRentCharges(owner.id, tenant.id);
  // Welcome them on WhatsApp straight away (with their My PG link), before any receipt for money paid at move-in.
  await sendWelcome(owner.id, tenant.id);
  const paidNow = int(fd, "paidNow") ?? 0;
  if (paidNow > 0) {
    // Collected at move-in: each charge (deposit, first rent...) is paid on its own, so the money is split between them,
    // oldest first, and every part has its own payment and receipt.
    let left = paidNow;
    const method = PAYMENT_METHODS.includes(str(fd, "method") as never) ? str(fd, "method") : "UPI";
    const paidOn = moveIn > today() ? today() : moveIn;
    for (const c of await openChargesOfTenant(tenant.id)) {
      if (left <= 0) break;
      const part = Math.min(left, c.open);
      const created = await db.payment.create({ data: { tenantId: tenant.id, chargeId: c.id, amount: part, paidOn, method, note: "Collected at move-in", ...(method === "CASH" ? reconciledNow("owner") : {}) } });
      left -= part;
      await sendPaymentReceipt(created.id);
    }
    if (left > 0) {
      // More than was due: the rest is an advance, not tied to a charge yet.
      const created = await db.payment.create({ data: { tenantId: tenant.id, amount: left, paidOn, method, note: "Collected at move-in (advance)", ...(method === "CASH" ? reconciledNow("owner") : {}) } });
      await sendPaymentReceipt(created.id);
    }
  }
  redirect(`/tenants/${tenant.id}?welcome=1`);
}

export async function updateTenant(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("tenants.manage");
  await ownedTenant(owner.id, id);
  const p = profile(fd);
  const problem = checkProfile(p);
  if (problem) return { error: problem };
  const rent = int(fd, "monthlyRent");
  if (rent === null || rent <= 0) return { error: tr("errMonthlyRent") };
  const dueDay = int(fd, "rentDueDay");
  if (!dueDay || dueDay < 1 || dueDay > 28) return { error: tr("errDueDay") };
  // A new ID photo replaces the old one (and its number); no photo leaves the ID as it was.
  const idUp = await idFromForm(fd);
  if (idUp && "error" in idUp) return { error: tr("idBadPhoto") };
  if (idUp && idUp.status === "unsupported") return { error: tr("idTypeNotAccepted") };
  if (idUp && idUp.status === "unreadable") return { error: tr("idUnreadable") };
  const idData = idUp ? { idType: idUp.type, idNumber: idUp.number, idPhoto: idUp.photo, idPhotoMime: idUp.mime } : {};
  await db.tenant.update({ where: { id }, data: { ...p, ...idData, monthlyRent: rent, rentDueDay: dueDay } });
  revalidatePath(`/tenants/${id}`);
  return { ok: tr("tenantSavedRent"), at: Date.now() };
}

export async function changeBed(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const { owner, staff } = await requireCapActor("tenants.manage");
  const t = await ownedTenant(owner.id, id);
  if (t.status === "MOVED_OUT") return { error: tr("errMovedOut") };
  const result = await vacantBed(owner.id, str(fd, "bedId"), tr, id);
  if ("error" in result) return { error: result.error };
  await db.tenant.update({
    where: { id },
    data: { bedId: result.bed.id, propertyId: result.bed.room.propertyId },
  });
  await noteRoomGenderMismatch(owner.id, id, t.gender, result.bed.id, staff?.name ?? owner.name);
  revalidatePath(`/tenants/${id}`);
  return { ok: tr("bedMoved", { r: result.bed.room.number, b: result.bed.label }), at: Date.now() };
}

export async function giveNotice(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr, lang } = await getT();
  const { owner, staff } = await requireCapActor("tenants.manage");
  const t = await ownedTenant(owner.id, id);
  if (t.status !== "ACTIVE") return { error: tr("errNotActive") };
  const leaving = parseDateInput(str(fd, "moveOutDate"));
  if (!leaving) return { error: tr("errExpectedMoveOut") };
  if (leaving < t.moveInDate) return { error: tr("errMoveOutBefore") };
  // At least the notice period from today, unless the reason for leaving earlier is written down.
  const gate = noticeGate(owner.noticeDays, leaving, fd, tr, lang);
  if ("error" in gate) return { error: gate.error };
  await db.tenant.update({
    where: { id },
    data: { status: "NOTICE", noticeDate: today(), moveOutDate: leaving },
  });
  if (gate.early) await recordEarlyLeave(owner.id, id, t.name, staff?.name ?? owner.name, gate.early);
  revalidatePath(`/tenants/${id}`);
  return { ok: tr("noticeRecorded"), at: Date.now() };
}

export async function cancelNotice(id: string, _: FormState): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("tenants.manage");
  const t = await ownedTenant(owner.id, id);
  if (t.status !== "NOTICE") return { error: tr("errNotOnNotice") };
  await db.tenant.update({
    where: { id },
    data: { status: "ACTIVE", noticeDate: null, moveOutDate: null },
  });
  revalidatePath(`/tenants/${id}`);
  return { ok: tr("noticeWithdrawn"), at: Date.now() };
}

export async function moveOut(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr, lang } = await getT();
  const { owner, staff } = await requireCapActor("tenants.manage");
  const t = await ownedTenant(owner.id, id);
  if (t.status === "MOVED_OUT") return { error: tr("errAlreadyMovedOut") };
  const date = parseDateInput(str(fd, "moveOutDate"));
  if (!date) return { error: tr("errMoveOutDate") };
  if (date < t.moveInDate) return { error: tr("errMoveOutBefore") };
  // Someone who never gave notice follows the notice period; someone on notice cannot leave before the date they gave without a reason either.
  const gate =
    t.status === "ACTIVE"
      ? noticeGate(owner.noticeDays, date, fd, tr, lang)
      : t.status === "NOTICE" && t.moveOutDate
        ? noticeGate(owner.noticeDays, date, fd, tr, lang, { earliest: t.moveOutDate, onNotice: true })
        : { early: null };
  if ("error" in gate) return { error: gate.error };
  if (gate.early) await recordEarlyLeave(owner.id, id, t.name, staff?.name ?? owner.name, gate.early);
  // Bill everything up to the move-out date, then free the bed.
  await db.tenant.update({ where: { id }, data: { moveOutDate: date } });
  await syncRentCharges(owner.id, id);
  await db.tenant.update({ where: { id }, data: { status: "MOVED_OUT" } });
  // Tells the tenant page to play the small "moved out" moment, once.
  (await cookies()).set("nv_moment", `movedout:${id}`, { maxAge: 30, path: "/", sameSite: "lax" });
  revalidatePath(`/tenants/${id}`);
  return { ok: tr("movedOutOk"), at: Date.now() };
}

export async function addCharge(tenantId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("finance.edit");
  await ownedTenant(owner.id, tenantId);
  const type = str(fd, "type");
  if (!CHARGE_TYPES.includes(type as never)) return { error: tr("errChargeType") };
  const amount = int(fd, "amount");
  if (!amount || amount <= 0) return { error: tr("errEnterAmount") };
  const dueDate = parseDateInput(str(fd, "dueDate")) ?? today();
  await db.charge.create({
    data: {
      tenantId,
      type,
      period: null,
      description: str(fd, "description") || chargeLabel[type],
      amount,
      dueDate,
    },
  });
  revalidatePath(`/tenants/${tenantId}`);
  return { ok: tr("chargeAdded"), at: Date.now() };
}

export async function deleteCharge(chargeId: string, _: FormState): Promise<FormState> {
  const { t: tr } = await getT();
  const owner = await requireCap("finance.edit");
  const c = await db.charge.findFirst({ where: { id: chargeId, tenant: { ownerId: owner.id } } });
  if (!c) return { error: tr("errChargeNotFound") };
  if (c.type === "RENT") {
    // Keep the month marked as billed by zeroing it, so it is not re-created.
    await db.charge.update({
      where: { id: chargeId },
      data: { amount: 0, description: `${c.description} (waived)` },
    });
  } else {
    await db.charge.delete({ where: { id: chargeId } });
  }
  revalidatePath(`/tenants/${c.tenantId}`);
  return { ok: tr("chargeRemoved"), at: Date.now() };
}

