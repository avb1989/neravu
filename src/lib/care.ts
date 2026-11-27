import "server-only";
import { db } from "./db";
import { addDays, today } from "./dates";
import { nextAfterDone } from "./jobs";
import { canonicalCategory } from "./format";
import { SIMILAR_BITS, hamming } from "./image-hash";
import { expenseCategoryFor, periodFor } from "./upkeep";
import { billStateFor, proofFor, type CareKind } from "./care-rules";

// Loaded when needed: it sends WhatsApp, which itself uses this file.
const tellOwner = async (ownerId: string, who: string, amount: number, what: string) => (await import("./money-alerts")).tellExpense(ownerId, who, amount, what, "CASH");

// The care log: one place for everything done to look after the PG, whether it came from a WhatsApp
// photo, a WhatsApp message or the portal. Saving an entry also makes the records it implies (the
// expense, the service history and next date, the equipment date, the complaint) and remembers them,
// so changing the entry's type later can undo them cleanly.

export type Actor = { ownerId: string; staffId: string | null; byName: string };
export type PhotoIn = { mime: string; data: Buffer | Uint8Array; sha256: string; phash: string };
export type Source = "WHATSAPP" | "PORTAL";

export type SaveInput = {
  actor: Actor;
  source: Source;
  at?: Date;
  kind: CareKind;
  jobId?: string | null;
  checklistId?: string | null;
  assetId?: string | null;
  assetField?: "warrantyUntil" | "amcUntil" | null;
  assetDate?: Date | null;
  title?: string | null;
  note?: string | null;
  amount?: number | null;
  vendor?: string | null;
  isBill?: boolean;
  billDate?: Date | null;
  nextDate?: Date | null;
  addExpense?: boolean;
  category?: string | null;
  photo?: PhotoIn | null;
  /** More photos of the work (not the bill), e.g. from the Done panel. */
  extraPhotos?: PhotoIn[];
  /** The person says no bill was given: nothing is chased, the owner sees "No bill". */
  noBill?: boolean;
  movePhotoIds?: string[];
  tickAll?: boolean;
  /** The PG this belongs to (for an expense or a problem). Used only when it is one of the owner's; else the owner's only PG, if there is one. */
  propertyId?: string | null;
};

export type Saved = {
  entryId: string;
  kind: CareKind;
  title: string;
  at: Date;
  amount: number | null;
  expenseAdded: boolean;
  billNeeded: boolean;
  nextDue: Date | null;
  complaintId: string | null;
  reused: boolean;
  done?: number;
  total?: number;
};
export type SaveError = { error: "gone" | "amount" | "title" };

const cap = (n: number | null | undefined) => (n && n > 0 ? Math.min(Math.round(n), 10_000_000) : null);
const bytes = (b: Buffer | Uint8Array) => new Uint8Array(b);

/** Was this photo already used for another care entry or saved as a bill? Same check as for bills. */
export async function photoReused(ownerId: string, p: { sha256: string; phash: string }, exceptEntryId?: string): Promise<boolean> {
  const notThis = exceptEntryId ? { entryId: { not: exceptEntryId } } : {};
  if (await db.carePhoto.findFirst({ where: { ownerId, sha256: p.sha256, ...notThis }, select: { id: true } })) return true;
  if (await db.expenseReceipt.findFirst({ where: { sha256: p.sha256, expense: { ownerId } }, select: { expenseId: true } })) return true;
  // A featureless photo (blank wall, dark shot) has almost no fingerprint: only exact copies count then.
  const bits = [...p.phash].reduce((n, h) => n + parseInt(h, 16).toString(2).replace(/0/g, "").length, 0);
  if (bits < 4 || bits > 60) return false;
  const since = addDays(new Date(), -400);
  const care = await db.carePhoto.findMany({ where: { ownerId, createdAt: { gte: since }, ...notThis }, select: { phash: true } });
  if (care.some((c) => hamming(c.phash, p.phash) <= SIMILAR_BITS)) return true;
  const bills = await db.expenseReceipt.findMany({ where: { phash: { not: null }, expense: { ownerId }, createdAt: { gte: since } }, select: { phash: true } });
  return bills.some((b) => hamming(b.phash!, p.phash) <= SIMILAR_BITS);
}

async function pickProperty(ownerId: string, chosen?: string | null): Promise<string | null> {
  if (chosen && (await db.property.findFirst({ where: { id: chosen, ownerId }, select: { id: true } }))) return chosen;
  return onlyProperty(ownerId);
}

async function onlyProperty(ownerId: string): Promise<string | null> {
  const ps = await db.property.findMany({ where: { ownerId }, select: { id: true }, take: 2 });
  return ps.length === 1 ? ps[0].id : null;
}

/** Tick (or untick) checklist items for today / this week, keep when each was ticked, and keep the day's care entry. */
export async function tickItems(
  actor: Actor,
  checklistId: string,
  items: string[] | "all",
  checked: boolean,
  source: Source,
  at = new Date(),
): Promise<{ entryId: string; title: string; done: number; total: number; left: string[] } | null> {
  const c = await db.checklist.findFirst({ where: { id: checklistId, ownerId: actor.ownerId, active: true } });
  if (!c) return null;
  const list = items === "all" ? c.items : items.filter((i) => c.items.includes(i));
  const period = periodFor(c.frequency, today(at));
  const run = await db.checklistRun.findUnique({ where: { checklistId_period: { checklistId: c.id, period } } });
  const set = new Set(run?.doneItems ?? []);
  const times = { ...((run?.tickedAt as Record<string, string> | null) ?? {}) };
  for (const i of list) {
    if (checked) {
      if (!set.has(i)) times[i] = at.toISOString();
      set.add(i);
    } else {
      set.delete(i);
      delete times[i];
    }
  }
  await db.checklistRun.upsert({
    where: { checklistId_period: { checklistId: c.id, period } },
    create: { checklistId: c.id, period, doneItems: [...set], byName: actor.byName, tickedAt: times },
    update: { doneItems: [...set], byName: actor.byName, tickedAt: times },
  });
  const entry = await ensureChecklistEntry(actor, c, period, source, at);
  const done = c.items.filter((i) => set.has(i)).length;
  return { entryId: entry.id, title: c.title, done, total: c.items.length, left: c.items.filter((i) => !set.has(i)) };
}

async function ensureChecklistEntry(actor: Actor, c: { id: string; title: string; propertyId: string | null }, period: Date, source: Source, at: Date) {
  const found = await db.careEntry.findUnique({ where: { checklistId_period: { checklistId: c.id, period } } });
  if (found) return found;
  try {
    return await db.careEntry.create({
      data: {
        ownerId: actor.ownerId,
        propertyId: c.propertyId,
        kind: "HOUSEKEEPING",
        title: c.title,
        at,
        byName: actor.byName,
        staffId: actor.staffId,
        source,
        proof: "TAP",
        checklistId: c.id,
        period,
      },
    });
  } catch {
    // Two ticks at the same moment: the other one made it.
    return (await db.careEntry.findUnique({ where: { checklistId_period: { checklistId: c.id, period } } }))!;
  }
}

/** Save one care entry and everything it implies. Never trusts ids: each is checked against the owner. */
export async function saveCare(i: SaveInput): Promise<Saved | SaveError> {
  const { actor } = i;
  const ownerId = actor.ownerId;
  const at = i.at ?? new Date();
  const day = today(at);
  const amount = cap(i.amount);
  const isBill = !!i.isBill && !!(i.photo || i.movePhotoIds?.length);
  const extra = i.extraPhotos ?? [];
  const hasPhoto = !!(i.photo || i.movePhotoIds?.length || extra.length);
  let reused = false;
  for (const p of [i.photo, ...extra]) if (p && !reused) reused = await photoReused(ownerId, p);
  const rows = [
    ...(i.photo ? [{ ownerId, mime: i.photo.mime, data: bytes(i.photo.data), sha256: i.photo.sha256, phash: i.photo.phash, isBill }] : []),
    ...extra.map((p) => ({ ownerId, mime: p.mime, data: bytes(p.data), sha256: p.sha256, phash: p.phash, isBill: false })),
  ];
  const photoCreate = rows.length ? { create: rows } : undefined;
  // "No bill": nothing to chase; a caretaker's payment still shows to the owner as "No bill".
  const billFor = (amount: number | null) => (i.noBill ? (actor.staffId && amount ? "NOT_GIVEN" : null) : actor.staffId ? billStateFor(amount, isBill) : null);
  const movePhotos = async (entryId: string) => {
    if (i.movePhotoIds?.length) await db.carePhoto.updateMany({ where: { id: { in: i.movePhotoIds }, ownerId }, data: { entryId, isBill } });
  };
  const base = {
    ownerId,
    at,
    byName: actor.byName,
    staffId: actor.staffId,
    source: i.source,
    proof: proofFor(hasPhoto, isBill),
    note: i.note?.slice(0, 300) ?? null,
    reusedPhoto: reused,
  };
  // Any photo that came with an expense is kept with it, so the portal shows it against that expense. It used to be kept only
  // when it was marked as a bill, so a photo the caretaker sent with an amount ("diesel 2000") never showed on the expense.
  const receipt = (e: { mime: string; data: Buffer | Uint8Array; sha256: string; phash: string } | null | undefined) =>
    e ? { create: { mime: e.mime, data: bytes(e.data), sha256: e.sha256, phash: e.phash } } : undefined;

  if (i.kind === "HOUSEKEEPING") {
    const c = await db.checklist.findFirst({ where: { id: i.checklistId ?? "", ownerId, active: true } });
    if (!c) return { error: "gone" };
    const t = i.tickAll ? await tickItems(actor, c.id, "all", true, i.source, at) : null;
    const entry = t ? await db.careEntry.findUniqueOrThrow({ where: { id: t.entryId } }) : await ensureChecklistEntry(actor, c, periodFor(c.frequency, day), i.source, at);
    if (photoCreate || i.movePhotoIds?.length) {
      await db.careEntry.update({ where: { id: entry.id }, data: { proof: "PHOTO", photoAsked: false, reusedPhoto: entry.reusedPhoto || reused, photos: photoCreate } });
      await movePhotos(entry.id);
    }
    const run = await db.checklistRun.findUnique({ where: { checklistId_period: { checklistId: c.id, period: periodFor(c.frequency, day) } } });
    const done = c.items.filter((x) => run?.doneItems.includes(x)).length;
    return { entryId: entry.id, kind: "HOUSEKEEPING", title: c.title, at, amount: null, expenseAdded: false, billNeeded: false, nextDue: null, complaintId: null, reused, done, total: c.items.length };
  }

  if (i.kind === "SERVICE") {
    const j = await db.recurringJob.findFirst({ where: { id: i.jobId ?? "", ownerId, active: true } });
    if (!j) return { error: "gone" };
    // A machine with no regular service keeps its date; anything else moves on by its usual gap.
    const nextDue = i.nextDate && i.nextDate > day ? i.nextDate : j.everyDays > 0 ? nextAfterDone(day, j.everyDays) : j.nextDue;
    const addExpense = !!amount && i.addExpense !== false;
    // Only a caretaker's payment needs a bill chased; the owner knows what they paid.
    const billState = billFor(amount);
    const photoRow = i.photo ?? null;
    const entry = await db.$transaction(async (tx) => {
      let expenseId: string | null = null;
      if (addExpense) {
        const e = await tx.expense.create({
          data: {
            ownerId,
            propertyId: j.propertyId,
            category: expenseCategoryFor(j.category, j.title),
            amount: amount!,
            spentOn: i.billDate ?? day,
            vendor: i.vendor ?? j.vendorName,
            note: i.note ? `${j.title} · ${i.note}` : j.title,
            source: i.source === "WHATSAPP" ? "WHATSAPP" : "MANUAL",
            addedByName: actor.staffId ? actor.byName : null,
            addedByStaffId: actor.staffId,
            receipt: receipt(photoRow),
          },
        });
        expenseId = e.id;
      }
      const log = await tx.serviceLog.create({
        data: { ownerId, jobId: j.id, doneOn: day, byName: actor.byName, cost: amount, note: i.note?.slice(0, 300) ?? null, expenseId },
      });
      await tx.recurringJob.update({ where: { id: j.id }, data: { lastDone: day, lastDoneBy: actor.byName, nextDue } });
      return tx.careEntry.create({
        data: {
          ...base,
          propertyId: j.propertyId,
          kind: "SERVICE",
          title: j.title,
          amount,
          vendor: i.vendor ?? j.vendorName,
          billState,
          expenseId,
          serviceLogId: log.id,
          jobId: j.id,
          prevNextDue: j.nextDue,
          prevLastDone: j.lastDone,
          photos: photoCreate,
        },
      });
    });
    await movePhotos(entry.id);
    if (addExpense && actor.staffId) await tellOwner(ownerId, actor.byName, amount!, j.title);
    return { entryId: entry.id, kind: "SERVICE", title: j.title, at, amount, expenseAdded: addExpense, billNeeded: billState === "NEEDED", nextDue, complaintId: null, reused };
  }

  if (i.kind === "EXPENSE") {
    if (!amount) return { error: "amount" };
    const title = (i.title?.trim() || i.vendor?.trim() || "").slice(0, 120);
    const propertyId = await pickProperty(ownerId, i.propertyId);
    // Only a caretaker's payment needs a bill chased; the owner knows what they paid.
    const billState = billFor(amount);
    const entry = await db.$transaction(async (tx) => {
      const e = await tx.expense.create({
        data: {
          ownerId,
          propertyId,
          category: canonicalCategory(i.category ?? "Other"),
          amount,
          spentOn: i.billDate ?? day,
          vendor: i.vendor ?? null,
          note: i.note ?? (i.title ? i.title.slice(0, 200) : null),
          source: i.source === "WHATSAPP" ? "WHATSAPP" : "MANUAL",
          addedByName: actor.staffId ? actor.byName : null,
          addedByStaffId: actor.staffId,
          receipt: receipt(i.photo),
        },
      });
      return tx.careEntry.create({
        data: { ...base, propertyId, kind: "EXPENSE", title: title || canonicalCategory(i.category ?? "Other"), amount, vendor: i.vendor ?? null, billState, expenseId: e.id, photos: photoCreate },
      });
    });
    await movePhotos(entry.id);
    if (actor.staffId) await tellOwner(ownerId, actor.byName, amount, entry.title);
    return { entryId: entry.id, kind: "EXPENSE", title: entry.title, at, amount, expenseAdded: true, billNeeded: billState === "NEEDED", nextDue: null, complaintId: null, reused };
  }

  if (i.kind === "PROBLEM") {
    const title = (i.title ?? "").trim().slice(0, 200);
    if (!title) return { error: "title" };
    const propertyId = await pickProperty(ownerId, i.propertyId);
    const entry = await db.$transaction(async (tx) => {
      const c = await tx.complaint.create({
        data: {
          ownerId,
          propertyId,
          title,
          details: i.note?.slice(0, 1000) ?? null,
          source: actor.staffId ? "CARETAKER" : "OWNER",
          ...(i.photo ? { photoMime: i.photo.mime, photo: bytes(i.photo.data) } : {}),
        },
      });
      return tx.careEntry.create({ data: { ...base, propertyId, kind: "PROBLEM", title, complaintId: c.id, photos: photoCreate } });
    });
    await movePhotos(entry.id);
    return { entryId: entry.id, kind: "PROBLEM", title, at, amount: null, expenseAdded: false, billNeeded: false, nextDue: null, complaintId: entry.complaintId, reused };
  }

  // EQUIPMENT: a new warranty / service contract (AMC) date for a thing, read from a bill or tag.
  // (assetId is the thing's id: machines are things now.)
  const a = await db.recurringJob.findFirst({ where: { id: i.assetId ?? i.jobId ?? "", ownerId } });
  const field = i.assetField === "warrantyUntil" ? "warrantyUntil" : "amcUntil";
  if (!a || !i.assetDate) return { error: "gone" };
  const entry = await db.$transaction(async (tx) => {
    await tx.recurringJob.update({ where: { id: a.id }, data: { [field]: i.assetDate } });
    return tx.careEntry.create({
      data: { ...base, propertyId: a.propertyId, kind: "EQUIPMENT", title: a.title, amount, vendor: i.vendor ?? null, jobId: a.id, assetField: field, prevAssetDate: a[field], photos: photoCreate },
    });
  });
  await movePhotos(entry.id);
  return { entryId: entry.id, kind: "EQUIPMENT", title: a.title, at, amount, expenseAdded: false, billNeeded: false, nextDue: i.assetDate, complaintId: null, reused };
}

/**
 * Undo what an entry made: its expense, its service log (and put the service's dates back), its
 * equipment date, its complaint. Then the entry and its photos are deleted. Housekeeping ticks stay:
 * they were ticked one by one.
 */
export async function undoCare(ownerId: string, entryId: string): Promise<boolean> {
  const e = await db.careEntry.findFirst({ where: { id: entryId, ownerId } });
  if (!e) return false;
  await db.$transaction(async (tx) => {
    if (e.expenseId) await tx.expense.deleteMany({ where: { id: e.expenseId, ownerId } });
    if (e.serviceLogId) await tx.serviceLog.deleteMany({ where: { id: e.serviceLogId, ownerId } });
    // Put the service's dates back, unless a later entry has moved them since.
    const later = e.jobId ? await tx.careEntry.count({ where: { ownerId, jobId: e.jobId, kind: "SERVICE", at: { gt: e.at }, id: { not: e.id } } }) : 0;
    if (e.jobId && e.prevNextDue && !later) {
      await tx.recurringJob.updateMany({ where: { id: e.jobId, ownerId }, data: { nextDue: e.prevNextDue, lastDone: e.prevLastDone } });
    }
    if (e.assetField && (e.jobId || e.assetId)) {
      await tx.recurringJob.updateMany({ where: { id: (e.jobId ?? e.assetId)!, ownerId }, data: { [e.assetField]: e.prevAssetDate } });
    }
    if (e.complaintId) await tx.complaint.deleteMany({ where: { id: e.complaintId, ownerId } });
    await tx.careEntry.deleteMany({ where: { id: e.id } });
  });
  return true;
}

/**
 * Change what an entry is (the owner can always correct a guess). Photos move to the new entry; the
 * expense, service dates, equipment date and complaint from the old type are undone first.
 */
export async function changeCareType(ownerId: string, entryId: string, next: Omit<SaveInput, "actor" | "source" | "at" | "photo" | "movePhotoIds">): Promise<Saved | SaveError> {
  const e = await db.careEntry.findFirst({ where: { id: entryId, ownerId }, include: { photos: { select: { id: true, mime: true, data: true, sha256: true, phash: true, isBill: true } } } });
  if (!e) return { error: "gone" };
  // Keep the photos in memory: deleting the entry deletes its photo rows.
  const photos = e.photos;
  if (e.kind !== "HOUSEKEEPING") await undoCare(ownerId, entryId);
  else {
    await db.carePhoto.deleteMany({ where: { entryId: e.id } });
    await db.careEntry.update({ where: { id: e.id }, data: { proof: "TAP" } });
  }
  const actor = { ownerId, staffId: e.staffId, byName: e.byName };
  const first = photos[0];
  const saved = await saveCare({
    ...next,
    actor,
    source: e.source === "WHATSAPP" ? "WHATSAPP" : "PORTAL",
    at: e.at,
    amount: next.amount ?? e.amount,
    vendor: next.vendor ?? e.vendor,
    note: next.note ?? e.note,
    isBill: next.isBill ?? first?.isBill ?? false,
    photo: first ? { mime: first.mime, data: first.data, sha256: first.sha256, phash: first.phash } : null,
  });
  // Any further photos go with it.
  if (!("error" in saved) && photos.length > 1) {
    await db.carePhoto.createMany({
      data: photos.slice(1).map((p) => ({ entryId: saved.entryId, ownerId, mime: p.mime, data: p.data, sha256: p.sha256, phash: p.phash, isBill: p.isBill })),
    });
  }
  // The same photo is not "reused" just because it moved.
  // nor is a bill the owner already accepted asked for again.
  if (!("error" in saved)) {
    const keepOk = saved.billNeeded && (e.billState === "OK" || e.billState === "NOT_GIVEN");
    await db.careEntry.update({ where: { id: saved.entryId }, data: { reusedPhoto: false, ...(keepOk ? { billState: e.billState, billAsks: e.billAsks } : {}) } });
  }
  return saved;
}

/**
 * The photo of a finished cleaning round, from the checklist itself (no need to go through "Report a problem or bill"). It goes on today's (or this
 * week's) housekeeping entry for that list, which is made if it does not exist yet. Returns null if the list is gone.
 */
export async function addChecklistPhoto(actor: Actor, checklistId: string, photo: PhotoIn, at = new Date()): Promise<{ title: string } | null> {
  const c = await db.checklist.findFirst({ where: { id: checklistId, ownerId: actor.ownerId, active: true }, select: { id: true, title: true, propertyId: true, frequency: true } });
  if (!c) return null;
  const period = periodFor(c.frequency, today(at));
  const entry = await ensureChecklistEntry(actor, c, period, "PORTAL", at);
  await db.$transaction(async (tx) => {
    await tx.carePhoto.create({ data: { entryId: entry.id, ownerId: actor.ownerId, mime: photo.mime, data: bytes(photo.data), sha256: photo.sha256, phash: photo.phash, isBill: false } });
    await tx.careEntry.update({ where: { id: entry.id }, data: { proof: "PHOTO" } });
  });
  return { title: c.title };
}

/** A bill for an entry that was saved without one: keep it with the entry and its expense. */
export async function attachBill(ownerId: string, entryId: string, photo: PhotoIn): Promise<{ title: string } | null> {
  const e = await db.careEntry.findFirst({ where: { id: entryId, ownerId } });
  if (!e) return null;
  await db.$transaction(async (tx) => {
    await tx.carePhoto.create({ data: { entryId: e.id, ownerId, mime: photo.mime, data: bytes(photo.data), sha256: photo.sha256, phash: photo.phash, isBill: true } });
    await tx.careEntry.update({ where: { id: e.id }, data: { proof: "BILL", billState: null } });
    if (e.expenseId && (await tx.expense.findUnique({ where: { id: e.expenseId }, select: { id: true } }))) {
      const has = await tx.expenseReceipt.findUnique({ where: { expenseId: e.expenseId }, select: { expenseId: true } });
      if (!has) await tx.expenseReceipt.create({ data: { expenseId: e.expenseId, mime: photo.mime, data: bytes(photo.data), sha256: photo.sha256, phash: photo.phash } });
    }
  });
  return { title: e.title };
}

/** Entries still waiting for a bill that this bill could belong to: same amount, or same vendor within a week. */
export async function billCandidates(ownerId: string, bill: { amount: number | null; vendor: string | null; date: Date | null }) {
  const open = await db.careEntry.findMany({
    where: { ownerId, billState: { in: ["NEEDED", "NOT_GIVEN"] }, at: { gte: addDays(new Date(), -60) } },
    orderBy: { at: "desc" },
  });
  const vk = (v: string | null | undefined) => (v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return open.filter(
    (e) =>
      (bill.amount && e.amount === bill.amount) ||
      (vk(bill.vendor) && vk(bill.vendor) === vk(e.vendor) && (!bill.date || Math.abs(bill.date.getTime() - e.at.getTime()) < 8 * 86400_000)),
  );
}
