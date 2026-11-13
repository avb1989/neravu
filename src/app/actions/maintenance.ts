"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor, requireCap } from "@/lib/auth";
import { int, optStr, str } from "@/lib/forms";
import { parseDateInput, today } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { normalizeBill } from "@/lib/image-hash";
import { saveCare, type PhotoIn } from "@/lib/care";
import { alertProblem } from "@/lib/wa-care";
import { THING_TYPES, LIST_TYPES, firstDue, thingType, type LastDone } from "@/lib/things";
import { CHECKLIST_PRESETS, asServiceCategory } from "@/lib/upkeep";
import type { FormState } from "@/components/action-form";
import type { MsgKey } from "@/lib/i18n";

const done = () => revalidatePath("/", "layout");
const MAX_BASE64 = 3_500_000;

async function photoField(fd: FormData, name: string): Promise<PhotoIn | null> {
  const b64 = str(fd, name);
  if (!b64 || b64.length > MAX_BASE64 || !/^[A-Za-z0-9+/=]+$/.test(b64)) return null;
  return normalizeBill(Buffer.from(b64, "base64"));
}

/**
 * Owner or caretaker: a thing was looked after today (the Done panel). Optional photo of the work; what
 * was paid; and the bill: a photo of it, "no bill", or nothing paid. Moves the next date on.
 */
export async function thingDone(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  const bill = str(fd, "bill"); // photo | none | nopay
  const work = await photoField(fd, "workPhoto");
  const billPhoto = bill === "photo" ? await photoField(fd, "billPhoto") : null;
  const amount = bill === "nopay" ? null : int(fd, "amount");
  const saved = await saveCare({
    actor: { ownerId: owner.id, staffId: staff?.id ?? null, byName: staff?.name ?? owner.name },
    source: "PORTAL",
    kind: "SERVICE",
    jobId: id,
    amount: amount && amount > 0 ? amount : null,
    addExpense: true,
    photo: billPhoto,
    isBill: !!billPhoto,
    extraPhotos: work ? [work] : [],
    noBill: bill === "none",
    nextDate: parseDateInput(str(fd, "nextDate")),
    note: optStr(fd, "note")?.slice(0, 300) ?? null,
  });
  if ("error" in saved) return { error: t("claimGone") };
  done();
  return { ok: t("mtDoneOk", { title: saved.title }), at: Date.now() };
}

/** Owner or caretaker: something is broken. Goes to Complaints and (from a caretaker) to the owner on WhatsApp. */
export async function reportProblem(_: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  const title = str(fd, "title").slice(0, 200);
  if (!title) return { error: t("clErrTitle") };
  const saved = await saveCare({
    actor: { ownerId: owner.id, staffId: staff?.id ?? null, byName: staff?.name ?? owner.name },
    source: "PORTAL",
    kind: "PROBLEM",
    title,
    photo: await photoField(fd, "photo"),
  });
  if ("error" in saved) return { error: t("clErrTitle") };
  if (staff) await alertProblem(owner.id, saved.entryId).catch(() => undefined);
  done();
  return { ok: t("mtReported"), at: Date.now() };
}

/** Owner or caretaker: a reported problem is fixed. */
export async function problemFixed(complaintId: string): Promise<{ ok?: string; error?: string }> {
  const { owner } = await requireActor();
  await db.complaint.updateMany({ where: { id: complaintId, ownerId: owner.id }, data: { status: "CLOSED", resolvedAt: new Date() } });
  done();
  return { ok: "ok" };
}

/**
 * Owner: set up everything picked in "What does your PG have?" at once. Each thing gets its usual gap and a
 * first date from "when was it last done"; cleaning lists come ready, in the owner's language.
 */
export async function setupThings(input: { propertyId: string | null; things: { key: string; last: LastDone }[]; lists: string[] }): Promise<{ ok?: string; error?: string; n?: number }> {
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const pid = input.propertyId ? ((await db.property.findFirst({ where: { id: input.propertyId, ownerId: owner.id }, select: { id: true } }))?.id ?? null) : null;
  const day = today();
  const have = await db.recurringJob.findMany({ where: { ownerId: owner.id, active: true, propertyId: pid }, select: { kind: true } });
  const haveKinds = new Set(have.map((h) => h.kind));
  let n = 0;
  for (const pick of input.things.slice(0, 30)) {
    const tt = THING_TYPES.find((x) => x.key === pick.key);
    if (!tt || haveKinds.has(tt.key)) continue;
    const last: LastDone = ["month", "quarter", "longer", "unsure"].includes(pick.last) ? pick.last : "unsure";
    await db.recurringJob.create({
      data: {
        ownerId: owner.id,
        propertyId: pid,
        title: t(tt.label as MsgKey),
        kind: tt.key,
        category: tt.area,
        everyDays: tt.every,
        nextDue: firstDue(tt.every, last, day),
        remindDays: tt.every >= 60 ? 7 : 3,
      },
    });
    n++;
  }
  const haveLists = new Set((await db.checklist.findMany({ where: { ownerId: owner.id, active: true }, select: { title: true } })).map((c) => c.title));
  for (const key of input.lists.slice(0, 5)) {
    const p = CHECKLIST_PRESETS.find((x) => x.key === key);
    if (!p || !LIST_TYPES.some((l) => l.key === key) || haveLists.has(t(p.key as MsgKey))) continue;
    await db.checklist.create({ data: { ownerId: owner.id, propertyId: pid, title: t(p.key as MsgKey), frequency: p.frequency, items: p.items.map((i) => t(i as MsgKey)) } });
    n++;
  }
  done();
  return { ok: t("mtSetupOk", { n }), n };
}

/** Owner: add one thing by hand, or change one (name, gap, next date, who does it, usual cost, dates). */
export async function saveThing(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const title = str(fd, "title").slice(0, 120);
  if (!title) return { error: t("jobErrTitle") };
  const every = Math.min(Math.max(int(fd, "every") ?? 0, 0), 730);
  const cost = int(fd, "cost");
  const kind = thingType(optStr(fd, "kind"))?.key ?? null;
  const pidRaw = optStr(fd, "propertyId");
  const propertyId = pidRaw ? ((await db.property.findFirst({ where: { id: pidRaw, ownerId: owner.id }, select: { id: true } }))?.id ?? null) : null;
  const data = {
    title,
    kind,
    category: asServiceCategory(str(fd, "category") || thingType(kind)?.area || "OTHER"),
    everyDays: every,
    vendorName: optStr(fd, "vendorName")?.slice(0, 80) ?? null,
    vendorPhone: optStr(fd, "vendorPhone")?.slice(0, 20) ?? null,
    cost: cost && cost > 0 ? Math.min(cost, 10_000_000) : null,
    remindDays: Math.min(Math.max(int(fd, "remindDays") ?? 3, 0), 30),
    location: optStr(fd, "location")?.slice(0, 80) ?? null,
    warrantyUntil: parseDateInput(str(fd, "warrantyUntil")),
    amcUntil: parseDateInput(str(fd, "amcUntil")),
    propertyId,
  };
  const nextDue = parseDateInput(str(fd, "nextDue"));
  if (id) {
    const r = await db.recurringJob.updateMany({ where: { id, ownerId: owner.id }, data: { ...data, ...(nextDue ? { nextDue } : {}) } });
    if (!r.count) return { error: t("claimGone") };
  } else {
    await db.recurringJob.create({ data: { ...data, ownerId: owner.id, nextDue: nextDue ?? today() } });
  }
  done();
  return { ok: t("svcSaved"), at: Date.now() };
}

/** Owner: stop looking after this thing. Its history stays in Done. */
export async function removeThing(id: string): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("rooms.manage");
  await db.recurringJob.updateMany({ where: { id, ownerId: owner.id }, data: { active: false } });
  done();
  return { ok: "ok" };
}

/** Owner: skip "What does your PG have?" for now (the page stops opening by itself). */
export async function skipSetup(): Promise<void> {
  await requireCap("rooms.manage");
  const { cookies } = await import("next/headers");
  (await cookies()).set("mt_skip", "1", { maxAge: 60 * 60 * 24 * 365, path: "/", httpOnly: true, sameSite: "lax" });
}
