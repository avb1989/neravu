"use server";

import { revalidatePath } from "next/cache";
import { nextDueDate } from "@/lib/billing";
import { db } from "@/lib/db";
import { requireCapActor } from "@/lib/auth";
import { today } from "@/lib/dates";
import { syncRentCharges } from "@/lib/ledger";
import { sendWelcome } from "@/lib/welcome";
import { noteRoomGenderMismatch } from "@/lib/room-gender-check";
import { loadWaitingClaims } from "@/lib/stay-claims";
import { batchTotals, matchRegister, type RegisterMatch, type RegisterRow, type StayFlagKey } from "@/lib/stay-review";
import { isExcel, readRegisterExcel } from "@/lib/register-file";

export type SkipReason = "flagged" | "gone" | "bedTaken" | "noGender" | "badFigures";
export type AddResult =
  | { ok: true; added: number; batchId: string; totals: { count: number; rent: number; deposit: number }; skipped: { name: string; reason: SkipReason }[] }
  | { ok: false; error: "none" | "tooMany" };

/** Which flags stop a card from being added without being opened: any for "many at once", only duplicates when the register file agrees, none when the manager opened it. */
const BLOCKING: Record<"BULK" | "EXCEL" | "ROW", StayFlagKey[]> = {
  BULK: ["dupId", "dupPhone", "rentDiffers", "depositOdd", "sinceBad", "idUnread"],
  EXCEL: ["dupId", "dupPhone"],
  ROW: [],
};

/**
 * Add current tenants who sent their details, after the manager checked the figures against the register: one by one (ROW, figures may be corrected),
 * many with no flag at once (BULK) or those the register file agrees with (EXCEL). Each becomes a tenant on the bed they chose, with no deposit billed
 * and rent from the next due date; the same My PG link they hold now opens their real page, and they get the Welcome message.
 */
export async function addStayTenants(ids: string[], method: "ROW" | "BULK" | "EXCEL", fixes: Record<string, { rent: number; deposit: number }> = {}): Promise<AddResult> {
  const { owner, staff } = await requireCapActor("tenants.manage");
  const want = [...new Set(ids)];
  if (!want.length) return { ok: false, error: "none" };
  if (want.length > 80) return { ok: false, error: "tooMany" };
  const by = staff?.name ?? owner.name;
  const { claims } = await loadWaitingClaims(owner.id);
  const byId = new Map(claims.map((c) => [c.id, c]));
  const batchId = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const skipped: { name: string; reason: SkipReason }[] = [];
  const done: { tenantId: string; rent: number; deposit: number }[] = [];
  for (const id of want) {
    const c = byId.get(id);
    if (!c) {
      skipped.push({ name: "?", reason: "gone" });
      continue;
    }
    const fix = fixes[id];
    const rent = fix ? Math.round(fix.rent) : c.rent;
    const deposit = fix ? Math.round(fix.deposit) : c.deposit;
    if (c.flags.some((f) => BLOCKING[method].includes(f.key))) {
      skipped.push({ name: c.name, reason: "flagged" });
      continue;
    }
    if (!(rent > 0) || deposit < 0 || !c.moveInDate) {
      skipped.push({ name: c.name, reason: "badFigures" });
      continue;
    }
    const jr = await db.joinRequest.findFirst({ where: { id, ownerId: owner.id, status: "PENDING", existing: true }, omit: { idPhoto: false } });
    if (!jr?.bedId) {
      skipped.push({ name: c.name, reason: "gone" });
      continue;
    }
    if (jr.gender !== "MALE" && jr.gender !== "FEMALE" && jr.gender !== "OTHER") {
      skipped.push({ name: c.name, reason: "noGender" });
      continue;
    }
    const bed = await db.bed.findFirst({ where: { id: jr.bedId, room: { property: { ownerId: owner.id } } }, include: { room: true } });
    const taken = bed ? await db.tenant.findFirst({ where: { bedId: bed.id, status: { in: ["ACTIVE", "NOTICE"] } } }) : null;
    if (!bed || taken) {
      skipped.push({ name: c.name, reason: "bedTaken" });
      continue;
    }
    const dueDay = Math.min(jr.moveInDate!.getUTCDate(), 28);
    const tenant = await db.tenant.create({
      data: {
        name: jr.name,
        phone: jr.phone,
        email: jr.email,
        occupation: jr.occupation,
        gender: jr.gender,
        emergencyName: jr.emergencyName,
        emergencyPhone: jr.emergencyPhone,
        permanentAddress: jr.permanentAddress,
        language: jr.language,
        idType: jr.idType,
        idNumber: jr.idNumber,
        idPhoto: jr.idPhoto,
        idPhotoMime: jr.idPhotoMime,
        ...(jr.agreementAt ? { agreementAcceptedAt: jr.agreementAt } : {}),
        ...(jr.payToken ? { payToken: jr.payToken } : {}),
        ownerId: owner.id,
        propertyId: bed.room.propertyId,
        bedId: bed.id,
        monthlyRent: rent,
        deposit,
        rentDueDay: dueDay,
        moveInDate: jr.moveInDate!,
        billFrom: nextDueDate({ moveIn: jr.moveInDate!, dueDay, asOf: today() }),
      },
    });
    await db.joinRequest.update({
      where: { id },
      data: { status: "APPROVED", tenantId: tenant.id, checkedBy: by, checkedAt: new Date(), checkMethod: method, confirmedRent: rent, confirmedDeposit: deposit, batchId },
    });
    await db.complaint.updateMany({ where: { joinRequestId: jr.id, tenantId: null }, data: { tenantId: tenant.id } });
    if (jr.leaveDate) await db.tenantRequest.create({ data: { ownerId: owner.id, tenantId: tenant.id, kind: "NOTICE", date: jr.leaveDate, note: jr.leaveNote } });
    await noteRoomGenderMismatch(owner.id, tenant.id, tenant.gender, bed.id, by);
    await syncRentCharges(owner.id, tenant.id);
    done.push({ tenantId: tenant.id, rent, deposit });
  }
  // The Welcome message (with their My PG link) goes to each, a few at a time.
  for (let i = 0; i < done.length; i += 5) await Promise.all(done.slice(i, i + 5).map((d) => sendWelcome(owner.id, d.tenantId)));
  revalidatePath("/", "layout");
  return { ok: true, added: done.length, batchId, totals: batchTotals(done), skipped };
}

/** Within 10 minutes the manager can take back a batch that was added by mistake. Tenants who already have a payment stay. */
export async function undoStayBatch(batchId: string): Promise<{ undone: number; kept: number }> {
  const { owner } = await requireCapActor("tenants.manage");
  const rows = await db.joinRequest.findMany({ where: { ownerId: owner.id, batchId, status: "APPROVED", checkedAt: { gte: new Date(Date.now() - 10 * 60 * 1000) } }, select: { id: true, tenantId: true } });
  let undone = 0;
  let kept = 0;
  for (const r of rows) {
    if (!r.tenantId) continue;
    const pays = await db.payment.count({ where: { tenantId: r.tenantId } });
    if (pays > 0) {
      kept++;
      continue;
    }
    // The link (token) goes back to the request so the person still holds a working link.
    const tn = await db.tenant.findUnique({ where: { id: r.tenantId }, select: { payToken: true } });
    await db.tenant.delete({ where: { id: r.tenantId } });
    await db.joinRequest.update({ where: { id: r.id }, data: { status: "PENDING", tenantId: null, checkedBy: null, checkedAt: null, checkMethod: null, confirmedRent: null, confirmedDeposit: null, batchId: null, payToken: tn?.payToken ?? undefined } });
    undone++;
  }
  revalidatePath("/", "layout");
  return { undone, kept };
}

export type RegisterResult =
  | { ok: true; matches: RegisterMatch[]; notClaimed: RegisterRow[]; rows: number }
  | { ok: false; error: "noFile" | "notExcel" | "noHeader" | "noRent" | "empty" | "unreadable" | "tooBig" | "none" };

/** Match the waiting current tenants with the PG's register (an Excel file). Nothing is added here: the manager sees the result first. */
export async function matchRegisterFile(fd: FormData): Promise<RegisterResult> {
  const { owner } = await requireCapActor("tenants.manage");
  const file = fd.get("register");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "noFile" };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "tooBig" };
  const buf = Buffer.from(await file.arrayBuffer());
  if (!isExcel(buf)) return { ok: false, error: "notExcel" };
  const read = readRegisterExcel(buf);
  if ("error" in read) return { ok: false, error: read.error };
  const { claims } = await loadWaitingClaims(owner.id);
  if (!claims.length) return { ok: false, error: "none" };
  const m = matchRegister(read.rows, claims);
  return { ok: true, matches: m.matches, notClaimed: m.notClaimed, rows: read.rows.length };
}
