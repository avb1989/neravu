import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { makeT, type Lang } from "./i18n";
import { findSender, photoNote, step, stepLast, traceBegin, traceFlush, underLimit, type Sender } from "./wa-sender";
import { canonicalCategory, categoryText, fmtDate, rupees } from "./format";
import { today, parseDateInput } from "./dates";
import { scanEnabled } from "./receipt-ai";
import { careButton, carePhoto, careText, careWaitingText, careYesNo, latestCarePending, logExpenseEntry } from "./wa-care";
import { parseReceipt, type ReceiptData } from "./receipt";
import { billAmount, parseButton, replyIntent, type Inbound } from "./wa-inbound";
import { fetchMedia, sendButtons, sendList, sendText } from "./whatsapp";
import { categoryChoices } from "./expense-category";
import { tellExpense } from "./money-alerts";
import { handleTenantInbound, tenantsByPhone } from "./wa-tenant";
import { findDuplicate } from "./duplicates";
import { SIMILAR_BITS, hamming, normalizeBill } from "./image-hash";
import { inFlow } from "./wa-flow-context";
import { ALL_PG, askProperty, propertyAt, propertyChoices } from "./wa-property";

const KEEP_DAYS = 7;

function summary(t: ReturnType<typeof makeT>, r: ReceiptData, lang: Lang) {
  const date = r.date ? parseDateInput(r.date) : null;
  return t("waBillAsk", {
    amt: rupees(billAmount(r)),
    cat: categoryText(t, r.category),
    vendor: r.vendor ? ` · ${r.vendor}` : "",
    date: fmtDate(date ?? today(), lang),
  });
}

/** Handle one incoming WhatsApp message. Never throws: problems become a polite reply. */
export async function handleInbound(m: Inbound): Promise<void> {
  return inFlow("reply-bills", async () => {
    try {
      await handleOne(m);
    } finally {
      // After the reply: write the trace in one go, and now and then tidy old rows. Neither keeps the person waiting.
      await traceFlush(m.id, m.from);
      if (Math.random() < 0.05) await tidy();
    }
  });
}

/** Old message ids, waiting questions and care notices are cleared out. */
async function tidy() {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400_000);
  await Promise.all([
    db.waInbound.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.pendingExpense.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.pendingCare.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    db.careNotice.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 40 * 86400_000) } } }),
  ]).catch(() => undefined);
}

async function handleOne(m: Inbound): Promise<void> {
  // A webhook can be delivered more than once: handle each message id only once.
  try {
    await db.waInbound.create({ data: { id: m.id, waFrom: m.from } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      console.log(`WhatsApp inbound: ${m.kind} already handled, skipped`);
      return;
    }
    throw e;
  }
  traceBegin(m.id, m.from);
  await step(m.id, m.kind);
  const sender = await findSender(m.from);
  console.log(`WhatsApp inbound: ${m.kind} from ...${m.from.slice(-4)} -> ${typeof sender === "string" ? sender : "known sender"}`);
  if (sender === "unknown" || sender === "ambiguous") {
    // Not an owner or caretaker. A tenant is pointed to My PG (payments are made and proved there, not here).
    const tenants = sender === "unknown" ? await tenantsByPhone(m.from) : [];
    if (sender === "unknown" && tenants.length) {
      await handleTenantInbound(m, tenants);
      return;
    }
    await step(m.id, `sender ${sender}`);
    if (m.kind !== "other") await inFlow("reply-unknown", () => sendText(m.from, makeT("en")(sender === "unknown" ? "waUnknown" : "waAmbiguous")));
    return;
  }
  const t = makeT(sender.lang);
  await step(m.id, "known sender");

  if (m.kind === "image") return onPhoto(m, sender, t);
  if (m.kind === "document") {
    if (m.mime?.startsWith("image/")) return onPhoto(m, sender, t);
    await sendText(m.from, t("waBillPhotoOnly"));
    return;
  }
  const catAsk = /^exp_cat_([a-z0-9]{10,40})$/.exec(m.buttonId ?? "");
  if (catAsk) return askBillCategory(m.from, sender, t, catAsk[1]);
  const catPick = /^expk_([a-z0-9]{10,40})_(\d{1,2})$/.exec(m.buttonId ?? "");
  if (catPick) return pickBillCategory(m.from, sender, t, catPick[1], Number(catPick[2]));
  const photoPick = /^phg_([a-z0-9]{10,40})_(\d{1,2})$/.exec(m.buttonId ?? "");
  if (photoPick) return pickPhotoProperty(m, sender, t, photoPick[1], Number(photoPick[2]));
  const propPick = /^expp_([a-z0-9]{10,40})_(\d{1,2})$/.exec(m.buttonId ?? "");
  if (propPick) return pickBillProperty(m.from, sender, t, propPick[1], Number(propPick[2]));
  const button = parseButton(m.buttonId);
  if (button) return onAnswer(m.from, sender, t, button.answer, button.pendingId);
  if (m.kind === "button" && (await careButton(m, sender, t))) return;
  if (m.kind === "text") {
    if (await careWaitingText(m, sender, t)) return;
    const answer = replyIntent(m.text);
    if (answer) {
      // Yes / No typed: for whichever question was asked last.
      const [care, bill] = await Promise.all([
        latestCarePending(m.from, sender.ownerId),
        db.pendingExpense.findFirst({ where: { waFrom: m.from, ownerId: sender.ownerId, status: "PENDING" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
      ]);
      if (care && (!bill || care.createdAt > bill.createdAt)) return void (await careYesNo(m, sender, t, care.id, answer));
      return onAnswer(m.from, sender, t, answer);
    }
    if (await careText(m, sender, t)) return;
  }
  await sendText(m.from, t("waBillHelp", { name: sender.name.split(" ")[0], pg: sender.pg }));
}

const billButtons = (t: ReturnType<typeof makeT>, id: string, dup: boolean) => [
  { id: `exp_yes_${id}`, title: dup ? t("waAddAnyway") : t("waYes") },
  { id: `exp_cat_${id}`, title: t("wcBtnCategory") },
  { id: `exp_no_${id}`, title: t("waNo") },
];

/** "Change category" was tapped on a bill: offer the likely categories first, then the usual ones. */
async function askBillCategory(from: string, sender: Sender, t: ReturnType<typeof makeT>, pendingId: string) {
  const p = await db.pendingExpense.findFirst({ where: { id: pendingId, waFrom: from, ownerId: sender.ownerId } });
  if (!p || p.status !== "PENDING") return void (await sendText(from, t("waBillAlready")));
  const d = p.data as unknown as ReceiptData & { catOptions?: string[] };
  const text = [d.vendor ?? "", ...(d.items ?? []).map((i) => i.name)].join(" ");
  const options = categoryChoices(text, canonicalCategory(d.category), 10);
  await db.pendingExpense.update({ where: { id: p.id }, data: { data: { ...d, catOptions: options } as unknown as Prisma.InputJsonValue } });
  await sendList(from, t("wcCatPick"), t("wcChoose"), options.map((c, i) => ({ id: `expk_${p.id}_${i}`, title: categoryText(t, c).slice(0, 24), description: categoryText(t, c).length > 24 ? categoryText(t, c).slice(0, 72) : undefined })));
}

/** A category row was tapped on a bill: ask again with the new category, so the person sees what will be saved. */
async function pickBillCategory(from: string, sender: Sender, t: ReturnType<typeof makeT>, pendingId: string, i: number) {
  const p = await db.pendingExpense.findFirst({ where: { id: pendingId, waFrom: from, ownerId: sender.ownerId } });
  if (!p || p.status !== "PENDING") return void (await sendText(from, t("waBillAlready")));
  const d = p.data as unknown as ReceiptData & { catOptions?: string[]; dup?: unknown };
  const cat = d.catOptions?.[i];
  if (!cat) return void (await sendText(from, t("waBillNoPending")));
  const next = { ...d, category: cat };
  await db.pendingExpense.update({ where: { id: p.id }, data: { data: next as unknown as Prisma.InputJsonValue } });
  await sendButtons(from, summary(t, next, sender.lang), billButtons(t, p.id, !!d.dup));
}

async function onPhoto(m: Inbound, sender: Sender, t: ReturnType<typeof makeT>) {
  await step(m.id, "photo");
  if (!scanEnabled()) {
    console.error("WhatsApp bill: ANTHROPIC_API_KEY is not set");
    return void (await sendText(m.from, t("waBillOff")));
  }
  if (!(await underLimit(sender.ownerId))) return void (await sendText(m.from, t("waBillLimit")));
  const media = m.mediaId ? await fetchMedia(m.mediaId) : null;
  await step(m.id, media ? `downloaded ${Math.round(media.bytes.length / 1024)}KB` : "DOWNLOAD FAILED");
  if (!media) console.error("WhatsApp bill: could not download the photo");
  if (!media || !media.mime.startsWith("image/")) return void (await sendText(m.from, media ? t("waBillPhotoOnly") : t("waBillFailed")));
  const img = await normalizeBill(media.bytes);
  await step(m.id, img ? "resized" : "RESIZE FAILED");
  const bytes = img ? new Uint8Array(img.data) : null;
  if (!img) return void (await sendText(m.from, t("waBillFailed")));

  // More than one PG: ask which one first, before anything is read, then carry on with this same photo.
  const { list, last } = await propertyChoices(sender.ownerId, sender.staffId);
  const props = await db.property.count({ where: { ownerId: sender.ownerId } });
  if (props > 1) {
    const waiting = await db.pendingCare.create({
      data: {
        ownerId: sender.ownerId,
        staffId: sender.staffId,
        senderName: sender.name,
        waFrom: m.from,
        status: "PROP",
        mime: img.mime,
        image: bytes!,
        at: m.ts && Math.abs(Date.now() - m.ts * 1000) < 2 * 86400_000 ? new Date(m.ts * 1000) : new Date(),
        data: { kind: "photo-prop", caption: m.caption ?? null, sha256: img.sha256, phash: img.phash, propOptions: list.map((p) => p.id) } as unknown as Prisma.InputJsonValue,
      },
    });
    await step(m.id, `asked which PG first (${props} PGs)`);
    await askProperty(m.from, t, `phg_${waiting.id}`, list, last);
    return;
  }
  return processPhoto(m, sender, t, img, null);
}

/** A PG row was tapped for a photo that was waiting: carry on with that photo, for that PG. */
async function pickPhotoProperty(m: Inbound, sender: Sender, t: ReturnType<typeof makeT>, id: string, i: number) {
  const p = await db.pendingCare.findFirst({ where: { id, ownerId: sender.ownerId, waFrom: m.from }, select: { id: true, status: true, data: true, mime: true, image: true, at: true } });
  if (!p || p.status !== "PROP" || !p.image || !p.mime) return void (await sendText(m.from, t("wcGone")));
  const d = p.data as unknown as { caption?: string | null; sha256?: string; phash?: string; propOptions?: string[] };
  const prop = await propertyAt(sender.ownerId, d.propOptions, i, t);
  if (!prop) return void (await sendText(m.from, t("wcGone")));
  // Claim it first so a double tap cannot read the same photo twice.
  const claimed = await db.pendingCare.updateMany({ where: { id, status: "PROP" }, data: { status: "DONE", image: null } });
  if (!claimed.count) return void (await sendText(m.from, t("wcGone")));
  await step(m.id, `PG picked: ${prop.name}`);
  const img = { data: Buffer.from(p.image), mime: p.mime, sha256: d.sha256 ?? "", phash: d.phash ?? "" };
  return processPhoto({ ...m, kind: "image", caption: d.caption ?? undefined, ts: Math.floor(p.at.getTime() / 1000) }, sender, t, img, prop);
}

/** Read the photo and ask what it is. `prop` is the PG the person chose (null when the owner has one PG, or when it is not known). */
async function processPhoto(m: Inbound, sender: Sender, t: ReturnType<typeof makeT>, img: { data: Buffer; mime: string; sha256: string; phash: string }, prop: { id: string; name: string } | null) {
  const bytes = new Uint8Array(img.data);
  // Upkeep first: a photo of work, a service bill, a tag or something broken goes to the care log.
  const care = await carePhoto(m, sender, t, img, prop);
  if (care === "failed") {
    console.error("WhatsApp photo: reading failed");
    return void (await sendText(m.from, t("waBillFailed")));
  }
  if (care === null) return;
  const data: ReceiptData = care;
  await step(m.id, data.isReceipt ? `read ${billAmount(data)}` : "read: not a bill");
  if (!data.isReceipt || billAmount(data) <= 0) return void (await sendText(m.from, t("waBillNotBill")));

  // Strict duplicate check: against saved expenses, and against a copy of this photo still waiting for Yes/No.
  const spentOn = data.date ? parseDateInput(data.date) : null;
  let dup = await findDuplicate(sender.ownerId, { sha256: img.sha256, phash: img.phash, amount: billAmount(data), vendor: data.vendor, spentOn });
  if (!dup) {
    const waiting = await db.pendingExpense.findMany({
      where: { ownerId: sender.ownerId, status: "PENDING", createdAt: { gte: new Date(Date.now() - 86400_000) } },
      select: { data: true, createdAt: true },
    });
    const twin = waiting.find((w) => {
      const d = w.data as { sha256?: string; phash?: string };
      return d.sha256 === img.sha256 || (d.phash && hamming(d.phash, img.phash) <= SIMILAR_BITS);
    });
    if (twin) dup = { expenseId: "", spentOn: spentOn ?? today(), amount: billAmount(data), vendor: data.vendor, reason: "SAME_PHOTO" };
  }
  const pending = await db.pendingExpense.create({
    data: {
      ownerId: sender.ownerId,
      staffId: sender.staffId,
      senderName: sender.name,
      waFrom: m.from,
      data: { ...data, sha256: img.sha256, phash: img.phash, ...(prop ? { propertyId: prop.id, propertyName: prop.name } : {}), dup: dup ? { expenseId: dup.expenseId, reason: dup.reason } : null } as unknown as Prisma.InputJsonValue,
      mime: img.mime,
      image: bytes,
    },
  });
  const forPg = prop ? `\n${t("wpFor", { prop: prop.name })}` : "";
  const ask = dup
    ? `${summary(t, data, sender.lang)}${forPg}\n\n${t("waDupAsk", { date: fmtDate(dup.spentOn, sender.lang), amt: rupees(dup.amount), vendor: dup.vendor ? ` · ${dup.vendor}` : "", why: t(`dup_${dup.reason}`) })}`
    : `${summary(t, data, sender.lang)}${forPg}`;
  const res = await sendButtons(m.from, ask, billButtons(t, pending.id, !!dup));
  await step(m.id, res.ok ? "asked OK" : `ASK FAILED (${res.detail.slice(0, 160)})`);
  if (!res.ok) console.error("WhatsApp bill: could not ask", res.detail);
}


async function onAnswer(from: string, sender: Sender, t: ReturnType<typeof makeT>, answer: "yes" | "no", pendingId?: string) {
  const pending = pendingId
    ? await db.pendingExpense.findFirst({ where: { id: pendingId, waFrom: from, ownerId: sender.ownerId } })
    : await db.pendingExpense.findFirst({ where: { waFrom: from, ownerId: sender.ownerId, status: "PENDING" }, orderBy: { createdAt: "desc" } });
  if (!pending) {
    await stepLast(from, "answer: nothing waiting");
    return void (await sendText(from, t("waBillNoPending")));
  }
  if (pending.status !== "PENDING") {
    await stepLast(from, `answer: already ${pending.status.toLowerCase()}`);
    return void (await sendText(from, t("waBillAlready")));
  }

  if (answer === "no") {
    const done = await db.pendingExpense.updateMany({ where: { id: pending.id, status: "PENDING" }, data: { status: "CANCELLED", image: new Uint8Array(0) } });
    await stepLast(from, "answer: No, not added");
    return void (await sendText(from, t(done.count ? "waBillCancelled" : "waBillAlready")));
  }

  // More than one PG: ask which one, then add. With one PG there is nothing to ask.
  const props = await db.property.findMany({ where: { ownerId: sender.ownerId }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  if (props.length <= 1) return addBill(from, sender, t, pending, props[0]?.id ?? null, null);
  const chosen = (pending.data as unknown as { propertyId?: string }).propertyId;
  // "All properties" was chosen: the expense is shared, so it is saved with no PG.
  if (chosen === ALL_PG) return addBill(from, sender, t, pending, null, t("wpAllName"));
  const known = chosen ? props.find((p) => p.id === chosen) : undefined;
  if (known) return addBill(from, sender, t, pending, known.id, known.name);
  const { list, last } = await propertyChoices(sender.ownerId, sender.staffId);
  await db.pendingExpense.update({ where: { id: pending.id }, data: { data: { ...(pending.data as object), propOptions: list.map((p) => p.id) } as unknown as Prisma.InputJsonValue } });
  await stepLast(from, `asked which PG (${props.length} PGs)`);
  await askProperty(from, t, `expp_${pending.id}`, list, last);
}

/** A PG row was tapped for a bill that is waiting: remember it and add the expense to that PG. */
async function pickBillProperty(from: string, sender: Sender, t: ReturnType<typeof makeT>, pendingId: string, i: number) {
  const pending = await db.pendingExpense.findFirst({ where: { id: pendingId, waFrom: from, ownerId: sender.ownerId } });
  if (!pending) return void (await sendText(from, t("waBillNoPending")));
  if (pending.status !== "PENDING") return void (await sendText(from, t("waBillAlready")));
  const prop = await propertyAt(sender.ownerId, (pending.data as unknown as { propOptions?: string[] }).propOptions, i, t);
  if (!prop) return void (await sendText(from, t("waBillNoPending")));
  await db.pendingExpense.update({ where: { id: pending.id }, data: { data: { ...(pending.data as object), propertyId: prop.id } as unknown as Prisma.InputJsonValue } });
  return addBill(from, sender, t, pending, prop.id === ALL_PG ? null : prop.id, prop.name);
}

/** Save the expense for a bill the person said Yes to. `propertyId` is the PG it belongs to (null when the owner has no PG yet). */
async function addBill(from: string, sender: Sender, t: ReturnType<typeof makeT>, pending: NonNullable<Awaited<ReturnType<typeof db.pendingExpense.findFirst>>>, propertyId: string | null, propertyName: string | null) {
  // Re-check what we stored, the same way as a fresh reading.
  const extra = pending.data as unknown as { sha256?: string; phash?: string; dup?: { expenseId: string } | null };
  const stored = pending.data as unknown as ReceiptData;
  // The category shown in the question (or picked with Change category) is the one saved, even if it is "Other".
  const r = {
    ...parseReceipt({ is_receipt: stored.isReceipt, vendor: stored.vendor, date: stored.date, category: stored.category, items: stored.items, total: stored.total }),
    category: canonicalCategory(stored.category),
  };
  const amount = billAmount(r);
  const expenseId = await db.$transaction(async (tx) => {
    // Claim it first so a double tap cannot add the bill twice.
    const claimed = await tx.pendingExpense.updateMany({ where: { id: pending.id, status: "PENDING" }, data: { status: "ADDED" } });
    if (!claimed.count) return null;
    const exp = await tx.expense.create({
      data: {
        ownerId: sender.ownerId,
        propertyId,
        category: canonicalCategory(r.category),
        amount,
        spentOn: (r.date && parseDateInput(r.date)) || today(),
        vendor: r.vendor,
        source: "WHATSAPP",
        addedByName: pending.senderName,
        addedByStaffId: pending.staffId,
        billTotal: r.total && r.total > 0 ? r.total : null,
        items: r.items.length ? { create: r.items.map((i) => ({ name: i.name, quantity: i.quantity, amount: i.amount })) } : undefined,
        mayBeDuplicate: !!extra.dup,
        duplicateOfId: extra.dup?.expenseId || null,
        receipt: pending.image.length ? { create: { mime: pending.mime, data: pending.image, sha256: extra.sha256 ?? null, phash: extra.phash ?? null } } : undefined,
      },
    });
    await tx.pendingExpense.update({ where: { id: pending.id }, data: { expenseId: exp.id, image: new Uint8Array(0) } });
    return exp.id;
  });
  if (!expenseId) {
    await stepLast(from, "answer: already added");
    return void (await sendText(from, t("waBillAlready")));
  }
  await stepLast(from, `answer: Yes, expense added ${amount}${await photoNote(expenseId)}`);
  await logExpenseEntry({
    ownerId: sender.ownerId,
    staffId: pending.staffId,
    byName: pending.senderName,
    expenseId,
    amount,
    vendor: r.vendor,
    title: r.vendor ?? categoryText(t, r.category),
    at: pending.createdAt,
  });
  if (pending.staffId) await tellExpense(sender.ownerId, pending.senderName, amount, r.vendor ?? categoryText(t, r.category), "CASH");
  const when = fmtDate((r.date && parseDateInput(r.date)) || today(), sender.lang);
  await sendText(from, propertyName ? t("waBillAddedPg", { amt: rupees(amount), cat: categoryText(t, r.category), prop: propertyName, when }) : t("waBillAdded", { amt: rupees(amount), cat: categoryText(t, r.category), when }));
}
