import "server-only";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { phoneKey } from "./join";
import { waNumber } from "./whatsapp-utils";
import { fetchMedia, sendText, sendTemplate, templateNames, careTemplates, type SendResult } from "./whatsapp";
import { alertOwner, inWindow } from "./wa-care";
import { normalizeBill } from "./image-hash";
import { fmtDate } from "./format";
import type { Inbound } from "./wa-inbound";

/**
 * Fixers (plumbers, electricians, vendors) never use the portal. They get the job on WhatsApp and answer on WhatsApp.
 * The caretaker or manager works the portal: they assign the job, see what the fixer sent, and pass it on to the tenant.
 */

/** A short job reference the fixer can quote. */
export const jobRef = (complaintId: string): string => complaintId.slice(-5).toUpperCase();

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function note(complaintId: string, message: string, extra: { status?: string; photo?: { mime: string; data: Uint8Array } } = {}, who = "Fixer", role = "FIXER") {
  await db.maintenanceUpdate.create({
    data: { complaintId, authorName: who, authorRole: role, message, status: extra.status ?? null, tenantVisible: false, photoMime: extra.photo?.mime ?? null, photo: extra.photo ? new Uint8Array(extra.photo.data) : null },
  });
}

/** Send the job to the assigned fixer on WhatsApp. Records on the ticket whether it went. */
export async function sendJobToFixer(complaintId: string): Promise<SendResult> {
  const c = await db.complaint.findUnique({
    where: { id: complaintId },
    select: {
      title: true, details: true, scheduledAt: true, assignedVendorName: true, assignedVendorPhone: true,
      property: { select: { name: true } },
      tenant: { select: { bed: { select: { room: { select: { number: true } } } } } },
      owner: { select: { name: true, businessName: true, language: true } },
    },
  });
  if (!c?.assignedVendorPhone || !c.assignedVendorName) return { ok: false, reason: "number", detail: "No fixer number" };
  const lang = asLang(c.owner.language);
  const t = makeT(lang);
  const ref = jobRef(complaintId);
  const pg = c.owner.businessName ?? c.owner.name;
  const place = [c.property?.name, c.tenant?.bed?.room.number ? t("fxRoom", { n: c.tenant.bed.room.number }) : null].filter(Boolean).join(", ") || pg;
  const when = c.scheduledAt ? fmtDate(c.scheduledAt, lang) : t("fxAnyTime");
  const what = clip(c.details ? `${c.title}. ${c.details}` : c.title, 250);
  const first = c.assignedVendorName.split(" ")[0];
  let res: SendResult;
  if (await inWindow(c.assignedVendorPhone)) {
    res = await sendText(waNumber(c.assignedVendorPhone) ?? c.assignedVendorPhone, t("fxJobText", { name: first, pg, what, place, when, ref }));
  } else {
    res = await sendTemplate({ phone: c.assignedVendorPhone, template: templateNames().fixerJob, language: c.owner.language, params: [first, pg, what, place, when, ref] });
  }
  await note(complaintId, res.ok ? `Job ${ref} sent to ${c.assignedVendorName} on WhatsApp.` : `Could not send the job to ${c.assignedVendorName} on WhatsApp (${res.detail}). Message them yourself.`, {}, "Neravu", "SYSTEM");
  return res;
}

/** Open jobs whose fixer has this WhatsApp number. */
export async function fixerJobsByPhone(from: string) {
  const key = phoneKey(from);
  if (key.length < 10) return [];
  const rows = await db.complaint.findMany({
    where: {
      assignedVendorPhone: { contains: key.slice(-6) },
      status: { notIn: ["RESOLVED"] },
      approvalStatus: { not: "PENDING" },
      updatedAt: { gte: new Date(Date.now() - 90 * 86_400_000) },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, ownerId: true, title: true, assignedVendorName: true, assignedVendorPhone: true, owner: { select: { language: true, businessName: true, name: true } } },
  });
  return rows.filter((r) => r.assignedVendorPhone && phoneKey(r.assignedVendorPhone) === key);
}

const DONE = /\b(done|completed?|finished|fixed|resolved)\b|ಮುಗಿ|ಆಯಿತು|पूरा|हो गया|ठीक कर/i;
const CANT = /\b(can'?t|cannot|unable|not able|busy)\b|ಆಗುವುದಿಲ್ಲ|नहीं हो|नहीं आ/i;
const COST = /(?:₹|rs\.?|rupees?|cost|bill|charge|amount)\s*[:=-]?\s*(\d{2,6})/i;

/** What a fixer sent. Never shown to the tenant by itself: the caretaker or manager decides. */
export async function handleFixerInbound(m: Inbound, jobs: Awaited<ReturnType<typeof fixerJobsByPhone>>): Promise<boolean> {
  // Several open jobs: a message with a job reference goes to that job, otherwise to the latest.
  const text = (m.text ?? m.caption ?? "").trim();
  const quoted = jobs.find((j) => new RegExp(`\\b${jobRef(j.id)}\\b`, "i").test(text));
  const job = quoted ?? jobs[0];
  const lang = asLang(job.owner.language);
  const t = makeT(lang);
  const name = job.assignedVendorName ?? "Fixer";
  const ref = jobRef(job.id);

  let photo: { mime: string; data: Uint8Array } | undefined;
  if (m.kind === "image" || (m.kind === "document" && m.mime?.startsWith("image/"))) {
    const media = m.mediaId ? await fetchMedia(m.mediaId) : null;
    const img = media && media.mime.startsWith("image/") ? await normalizeBill(media.bytes) : null;
    if (img) photo = { mime: img.mime, data: img.data };
  }

  let status: string | undefined;
  let line = text;
  if (!text && photo) line = t("fxPhotoOnly");
  if (text && DONE.test(text)) { status = "COMPLETED"; }
  else if (text && CANT.test(text)) { status = "ON_HOLD"; line = `${t("fxCant")}: ${text}`; }
  const cost = COST.exec(text)?.[1];
  if (cost) line = `${line} (${t("fxCost", { amt: cost })})`;
  if (!line) {
    await sendText(m.from, t("fxHelp", { ref }));
    return true;
  }

  await note(job.id, line.slice(0, 900), { status, photo }, name);
  if (status === "COMPLETED") await db.complaint.update({ where: { id: job.id }, data: { status: "COMPLETED", completedAt: new Date(), completionNote: line.slice(0, 900) } });
  else if (status === "ON_HOLD") await db.complaint.update({ where: { id: job.id }, data: { status: "ON_HOLD" } });
  await sendText(m.from, t(status === "COMPLETED" ? "fxThanksDone" : "fxGot", { ref }));

  // The people who run the building are told, so they can check and pass it on to the tenant.
  await tellCaretakers(job.ownerId, t("fxAlert", { name, what: job.title, msg: clip(line, 200) }));
  return true;
}

/** Tell the owner and every active caretaker, as a normal message when WhatsApp allows, else the alert template. */
export async function tellCaretakers(ownerId: string, text: string): Promise<void> {
  const [owner, staff] = await Promise.all([
    db.owner.findUnique({ where: { id: ownerId }, select: { language: true, businessName: true, name: true } }),
    db.staff.findMany({ where: { ownerId, active: true }, select: { phone: true, whatsappPhone: true } }),
  ]);
  if (!owner) return;
  await alertOwner(ownerId, text).catch(() => undefined);
  for (const s of staff) {
    const phone = s.whatsappPhone ?? s.phone;
    if (await inWindow(phone)) await sendText(waNumber(phone) ?? phone, text);
    else await sendTemplate({ phone, template: careTemplates().alert, language: owner.language, params: [owner.businessName ?? owner.name, text] });
  }
}
