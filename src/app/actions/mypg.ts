"use server";

import { alertStaff } from "@/lib/wa-staff";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { addDays, parseDateInput, today } from "@/lib/dates";
import { optStr, str } from "@/lib/forms";
import { fmtDate } from "@/lib/format";
import { earliestMoveOut } from "@/lib/notice";
import { tooMany } from "@/lib/throttle";
import { getT } from "@/lib/i18n/server";
import type { FormState } from "@/components/action-form";

async function tenantFor(token: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  return db.tenant.findUnique({
    where: { payToken: token },
    select: { id: true, ownerId: true, propertyId: true, status: true, moveInDate: true, name: true, bed: { select: { room: { select: { number: true } } } } },
  });
}

/** Someone who filled the "already live here" form and waits for the manager: they have a My PG link but are not a tenant yet. */
async function pendingFor(token: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return null;
  const j = await db.joinRequest.findFirst({
    where: { payToken: token, status: "PENDING" },
    select: { id: true, ownerId: true, propertyId: true, name: true, bedId: true },
  });
  if (!j) return null;
  const bed = j.bedId ? await db.bed.findUnique({ where: { id: j.bedId }, select: { room: { select: { number: true } } } }) : null;
  return { ...j, room: bed?.room.number ?? "-" };
}

async function shrinkPhoto(file: File): Promise<{ data: Uint8Array<ArrayBuffer>; mime: string } | null> {
  if (!file.type.startsWith("image/") || file.size === 0 || file.size > 8 * 1024 * 1024) return null;
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(Buffer.from(await file.arrayBuffer())).rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    return { data: Uint8Array.from(out), mime: "image/jpeg" };
  } catch {
    return null;
  }
}

/** Public, from the tenant's My PG link: report a problem, optionally with a photo. */
// A recorded or chosen video, after the phone has made it small (see ComplaintMedia).
const VIDEO_LIMIT = 3_600_000;

/** MP4 / MOV ("ftyp" box) or WebM (EBML header), from the first bytes; null for anything else. */
function videoKind(b: Uint8Array): string | null {
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) {
    const brand = String.fromCharCode(b[8], b[9], b[10], b[11]);
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

export async function submitTenantComplaint(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  if (await tooMany("tenant-complaint", 8, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const real = await tenantFor(token);
  const waiting = real ? null : await pendingFor(token);
  if ((!real || real.status === "MOVED_OUT") && !waiting) return { error: t("errBadLink") };
  const tn = real
    ? { id: real.id as string | null, ownerId: real.ownerId, propertyId: real.propertyId as string | null, name: real.name, room: real.bed?.room.number ?? "-" }
    : { id: null as string | null, ownerId: waiting!.ownerId, propertyId: waiting!.propertyId as string | null, name: waiting!.name, room: waiting!.room };
  const title = str(fd, "title").slice(0, 200);
  if (!title) return { error: t("mpComplaintNeedTitle") };
  const open = await db.complaint.count({ where: tn.id ? { tenantId: tn.id, status: { not: "CLOSED" }, source: "TENANT" } : { ownerId: tn.ownerId, tenantId: null, propertyId: tn.propertyId, source: "TENANT", status: { not: "CLOSED" }, details: { startsWith: t("msComplaintFrom", { name: tn.name, room: tn.room }) } } });
  if (open >= 10) return { error: t("tryAgainLater") };
  const file = fd.get("photo");
  const photo = file instanceof File && file.size > 0 ? await shrinkPhoto(file) : null;
  if (file instanceof File && file.size > 0 && !photo) return { error: t("mpBadPhoto") };
  const vf = fd.get("video");
  let video: { data: Uint8Array<ArrayBuffer>; mime: string } | null = null;
  if (vf instanceof File && vf.size > 0) {
    if (vf.size > VIDEO_LIMIT) return { error: t("mpVideoTooBig") };
    const bytes = new Uint8Array(await vf.arrayBuffer());
    // The label a phone gives a recording is unreliable, so look at the file itself.
    const mime = videoKind(bytes);
    if (!mime) return { error: t("mpBadVideo") };
    video = { data: bytes, mime };
  }
  const af = fd.get("audio");
  let audio: { data: Uint8Array<ArrayBuffer>; mime: string } | null = null;
  if (af instanceof File && af.size > 0) {
    const allowed = ["audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/ogg", "audio/aac"];
    if (af.size > 6 * 1024 * 1024 || !allowed.includes(af.type)) return { error: t("mtErrAudio") };
    const bytes = new Uint8Array(new ArrayBuffer(af.size));
    bytes.set(new Uint8Array(await af.arrayBuffer()));
    audio = { data: bytes, mime: af.type };
  }
  await db.complaint.create({
    data: {
      ownerId: tn.ownerId,
      tenantId: tn.id,
      propertyId: tn.propertyId,
      title,
      // Not a tenant yet: say who it is from, so the manager knows whom to answer.
      details: (tn.id ? "" : t("msComplaintFrom", { name: tn.name, room: tn.room }) + " ") + (optStr(fd, "details")?.slice(0, 1000) ?? ""),
      source: "TENANT",
      photo: photo?.data,
      photoMime: photo?.mime,
      video: video?.data,
      videoMime: video?.mime,
      audio: audio?.data ? Buffer.from(audio.data) : undefined,
      audioMime: audio?.mime,
    },
  });
  await alertStaff(tn.ownerId, (tt, origin) => tt("alProblem", { name: tn.name, room: tn.room, what: title, url: `${origin}/complaints` }));
  revalidatePath("/", "layout");
  return { ok: t("mpComplaintSent"), at: Date.now() };
}

/** Public: the tenant says they want to leave. It becomes a request the owner accepts; nothing changes by itself. */
export async function requestLeave(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const { t, lang } = await getT();
  if (await tooMany("tenant-leave", 6, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const tn = await tenantFor(token);
  const waiting = tn ? null : await pendingFor(token);
  if ((!tn || tn.status !== "ACTIVE") && !waiting) return { error: t("errBadLink") };
  const ownerId = tn ? tn.ownerId : waiting!.ownerId;
  const date = parseDateInput(str(fd, "date"));
  if (!date || date < today() || date > addDays(today(), 365)) return { error: t("mpLeaveBadDate") };
  // The agreement's notice period. Leaving earlier is for the manager to allow (with a written reason), not for the tenant to pick.
  const o = await db.owner.findUnique({ where: { id: ownerId }, select: { noticeDays: true } });
  const earliest = earliestMoveOut(o?.noticeDays ?? 30, today());
  if (date < earliest) return { error: t("mpLeaveTooSoon", { date: fmtDate(earliest, lang), n: o?.noticeDays ?? 30 }) };
  const data = { date, note: optStr(fd, "note")?.slice(0, 300) ?? null };
  if (!tn) {
    // Not added yet: the date is kept with their form and becomes their notice when the manager adds them.
    await db.joinRequest.update({ where: { id: waiting!.id }, data: { leaveDate: date, leaveNote: data.note } });
    revalidatePath("/", "layout");
    return { ok: t("mpLeaveSent"), at: Date.now() };
  }
  const pending = await db.tenantRequest.findFirst({ where: { tenantId: tn.id, kind: "NOTICE", status: "PENDING" } });
  if (pending) await db.tenantRequest.update({ where: { id: pending.id }, data });
  else await db.tenantRequest.create({ data: { ...data, ownerId: tn.ownerId, tenantId: tn.id, kind: "NOTICE" } });
  revalidatePath("/", "layout");
  return { ok: t("mpLeaveSent"), at: Date.now() };
}

/** Public: a tenant who is leaving asks for the deposit back. It shows up for the owner and caretaker to act on; nothing is paid by itself. */
export async function requestDeposit(token: string, _: FormState): Promise<FormState> {
  const { t } = await getT();
  if (await tooMany("tenant-deposit", 6, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const tn = await tenantFor(token);
  if (!tn || tn.status === "ACTIVE") return { error: t("errBadLink") };
  const pending = await db.tenantRequest.findFirst({ where: { tenantId: tn.id, kind: "DEPOSIT", status: "PENDING" } });
  if (!pending) {
    await db.tenantRequest.create({ data: { ownerId: tn.ownerId, tenantId: tn.id, kind: "DEPOSIT" } });
    await alertStaff(tn.ownerId, (tt, origin) => tt("alDeposit", { name: tn.name, room: tn.bed?.room.number ?? "-", url: `${origin}/tenants/${tn.id}/settlement` }));
  }
  revalidatePath("/", "layout");
  return { ok: t("mpDepositSent"), at: Date.now() };
}
