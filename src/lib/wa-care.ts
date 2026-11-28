import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import { makeT, type Lang } from "./i18n";
import { categoryText, fmtDate, rupees, whatsappNumber } from "./format";
import { addDays, parseDateInput, today } from "./dates";
import { periodFor, vendorMessage } from "./upkeep";
import { thingType } from "./things";
import { readCare, type CareContext } from "./care-ai";
import { categoryChoices, chooseCategory } from "./expense-category";
import { isQuickExpense } from "./wa-quick";
import { scanEnabled } from "./receipt-ai";
import { ALL_PG, askProperty, propertyAt, propertyChoices } from "./wa-property";
import { attachBill, billCandidates, saveCare, tickItems, type Actor, type PhotoIn, type Saved, type SaveInput } from "./care";
import { amountIn, careOptions, clock, guessCare, jobsToMention, type CareGuess, type CareRead } from "./care-rules";
import { careTemplates, sendButtons, sendImage, sendList, sendTemplate, sendText, uploadMedia, type SendResult } from "./whatsapp";
import { waNumber } from "./whatsapp-utils";
import { appOrigin } from "./url";
import { photoNote, step, stepLast, underLimit, type Sender } from "./wa-sender";
import type { Inbound } from "./wa-inbound";
import type { ReceiptData } from "./receipt";
import { inFlow } from "./wa-flow-context";

// Upkeep over WhatsApp: photos and messages about housekeeping, servicing, equipment and problems.
// Neravu reads them, guesses what they are, and asks once; nothing is saved until the person taps.

type T = ReturnType<typeof makeT>;

/** The PG's services, checklists and equipment, for the reader to match against. */
export async function careContext(ownerId: string, propertyId?: string | null): Promise<CareContext> {
  // With a PG chosen, only that PG's things (and the ones that belong to no PG in particular) are offered.
  const here = propertyId && propertyId !== ALL_PG ? { OR: [{ propertyId }, { propertyId: null }] } : {};
  const [things, checklists] = await Promise.all([
    db.recurringJob.findMany({
      where: { ownerId, active: true, ...here },
      select: { id: true, title: true, vendorName: true, category: true, kind: true, location: true, everyDays: true, warrantyUntil: true, amcUntil: true },
      orderBy: { nextDue: "asc" },
      take: 40,
    }),
    db.checklist.findMany({ where: { ownerId, active: true, ...here }, select: { id: true, title: true, items: true }, orderBy: { createdAt: "asc" }, take: 10 }),
  ]);
  // Things with a regular service can be "done"; machines (with warranty / contract dates) can get new dates.
  const services = things.filter((x) => x.everyDays > 0);
  const assets = things
    .filter((x) => x.warrantyUntil || x.amcUntil || thingType(x.kind)?.machine)
    .map((x) => ({ id: x.id, name: x.title, kind: x.kind ?? "OTHER", location: x.location }));
  return { services, checklists, assets };
}

/** Did this number message us in the last 23 hours? Then WhatsApp lets us send normal messages. */
export async function inWindow(phone: string | null | undefined): Promise<boolean> {
  const n = phone ? waNumber(phone) : null;
  if (!n) return false;
  return !!(await db.waInbound.findFirst({ where: { waFrom: n, createdAt: { gte: new Date(Date.now() - 23 * 3600_000) } }, select: { id: true } }));
}

const say = async (to: string, text: string) => {
  await sendText(to, text);
  return true;
};
const at = (m: Inbound) => (m.ts && Math.abs(Date.now() - m.ts * 1000) < 2 * 86400_000 ? new Date(m.ts * 1000) : new Date());
const actorOf = (s: Sender): Actor => ({ ownerId: s.ownerId, staffId: s.staffId, byName: s.name });
const ownerFirst = async (ownerId: string) => ((await db.owner.findUnique({ where: { id: ownerId }, select: { name: true } }))?.name ?? "").split(" ")[0];

type Pending = {
  read: CareRead | null;
  receipt: ReceiptData | null;
  guess: CareGuess;
  caption: string | null;
  options?: string[];
  attachTo?: string; // an entry waiting for this bill
  want?: "problem" | "amount";
  kind?: "PROBLEM" | "EXPENSE";
  /** The expense category worked out from the words, and the choices offered when the person wants another. */
  category?: string;
  catSure?: boolean;
  catOptions?: string[];
  sha256?: string;
  phash?: string;
  /** Which PG an expense or problem is for: the choices offered, and the one picked (when the owner has more than one). */
  propOptions?: string[];
  propertyId?: string;
  propertyName?: string;
};

async function newPending(m: Inbound, s: Sender, data: Pending, img: { data: Buffer; mime: string } | null) {
  return db.pendingCare.create({
    data: {
      ownerId: s.ownerId,
      staffId: s.staffId,
      senderName: s.name,
      waFrom: m.from,
      data: data as unknown as Prisma.InputJsonValue,
      mime: img?.mime ?? null,
      image: img ? new Uint8Array(img.data) : null,
      at: at(m),
    },
  });
}

const yesNo = (t: T, id: string, yes = t("waYes")) => [
  { id: `care_y_${id}`, title: yes },
  { id: `care_c_${id}`, title: t("wcBtnChange") },
  { id: `care_n_${id}`, title: t("waNo") },
];

/** Ask about one guess. Returns false when there is nothing sensible to ask (the caller shows the list). */
async function askGuess(to: string, t: T, lang: Lang, ownerId: string, id: string, p: Pending): Promise<boolean> {
  const g = p.guess;
  if (!g) return false;
  if (g.kind === "SERVICE") {
    const j = await db.recurringJob.findFirst({ where: { id: g.jobId, ownerId }, select: { title: true, vendorName: true } });
    if (!j) return false;
    const vendor = p.read?.vendor ?? j.vendorName;
    const d = p.read?.date ? parseDateInput(p.read.date) : null;
    const bits = [g.amount ? rupees(g.amount) : null, vendor, d ? fmtDate(d, lang) : null].filter(Boolean).join(" · ");
    const exp = g.amount ? t("wcAndExpense", { amt: rupees(g.amount) }) : "";
    await sendButtons(to, t("wcAskSvc", { title: j.title, details: bits ? `\n${bits}` : "", exp }), yesNo(t, id, t("wcBtnYesDone")));
    return true;
  }
  if (g.kind === "HOUSEKEEPING") {
    const c = await db.checklist.findFirst({ where: { id: g.checklistId, ownerId }, select: { title: true } });
    if (!c) return false;
    await sendButtons(to, t("wcAskCk", { title: c.title }), yesNo(t, id));
    return true;
  }
  if (g.kind === "EQUIPMENT") {
    const a = await db.recurringJob.findFirst({ where: { id: g.assetId, ownerId }, select: { title: true } });
    const d = parseDateInput(g.date);
    if (!a || !d) return false;
    await sendButtons(to, t("wcAskEq", { name: a.title, what: t(g.field === "warrantyUntil" ? "wcWarranty" : "wcAmc"), date: fmtDate(d, lang) }), yesNo(t, id));
    return true;
  }
  if (g.kind === "PROBLEM") {
    await sendButtons(to, t("wcAskProblem", { what: g.title || p.caption || "-", owner: await ownerFirst(ownerId) }), yesNo(t, id, t("wcBtnReport")));
    return true;
  }
  if (g.kind === "EXPENSE" && g.amount) {
    const cat = p.category ?? p.receipt?.category ?? "Other";
    const key = cat === "Other" || p.catSure === false ? "wcAskExpenseCatMaybe" : "wcAskExpenseCat";
    await sendButtons(to, t(key, { amt: rupees(g.amount), vendor: p.read?.vendor ? ` · ${p.read.vendor}` : "", cat: categoryText(t, cat) }), [
      { id: `care_y_${id}`, title: t("waYes") },
      { id: `care_c_${id}`, title: t("wcBtnCategory") },
      { id: `care_n_${id}`, title: t("waNo") },
    ]);
    return true;
  }
  return false;
}

/** "What is this for?": checklists, services (late and due first), Expense only, Something broken. */
async function askWhat(to: string, t: T, ownerId: string, pendingId: string) {
  const [cks, jobs] = await Promise.all([
    db.checklist.findMany({ where: { ownerId, active: true }, select: { id: true, title: true }, orderBy: { createdAt: "asc" } }),
    db.recurringJob.findMany({ where: { ownerId, active: true }, select: { id: true, title: true, nextDue: true, remindDays: true, vendorName: true, vendorPhone: true, everyDays: true } }),
  ]);
  const options = careOptions(cks, jobs.filter((j) => j.everyDays > 0), today());
  const row = (code: string, i: number) => {
    const title =
      code === "x" ? t("wcOptExpense") : code === "p" ? t("wcOptProblem") : code.startsWith("h:") ? (cks.find((c) => `h:${c.id}` === code)?.title ?? "") : (jobs.find((j) => `s:${j.id}` === code)?.title ?? "");
    return { id: `care_p_${pendingId}_${i}`, title, description: title.length > 24 ? title : undefined };
  };
  await db.pendingCare.update({ where: { id: pendingId }, data: { data: { ...((await db.pendingCare.findUnique({ where: { id: pendingId } }))?.data as object), options } } });
  await sendList(to, t("wcAskWhat"), t("wcChoose"), options.map(row));
}

/**
 * A photo from the owner or a caretaker. Returns the bill to hand to the expense flow when it is a plain
 * bill (groceries, diesel...), or null when the care flow took care of it.
 */
export async function carePhoto(m: Inbound, s: Sender, t: T, img: { data: Buffer; mime: string; sha256: string; phash: string }, prop: { id: string; name: string } | null = null): Promise<ReceiptData | null | "failed"> {
  let res: Awaited<ReturnType<typeof readCare>>;
  try {
    res = await readCare({ image: { base64: img.data.toString("base64"), mime: img.mime }, text: m.caption, ctx: await careContext(s.ownerId, prop?.id) });
  } catch (e) {
    await step(m.id, `READ FAILED (${(e as Error).message})`);
    return "failed";
  }
  const { read, receipt } = res;
  await step(m.id, `care read: ${read.kind}${read.serviceId ? " service" : ""}${read.checklistId ? " checklist" : ""}${read.assetId ? " equipment" : ""}`);
  const base = { read, receipt, caption: m.caption ?? null, sha256: img.sha256, phash: img.phash, ...(prop ? { propertyId: prop.id, propertyName: prop.name } : {}) };

  // A bill for work saved earlier without one.
  if (read.kind === "bill") {
    const cands = await billCandidates(s.ownerId, { amount: read.amount, vendor: read.vendor, date: read.date ? parseDateInput(read.date) : null });
    if (cands[0]) {
      const p = await newPending(m, s, { ...base, guess: null, attachTo: cands[0].id }, img);
      const e = cands[0];
      await sendButtons(m.from, t("wcAskBill", { title: e.title, date: fmtDate(today(e.at), s.lang), amt: e.amount ? rupees(e.amount) : "-" }), [
        { id: `care_y_${p.id}`, title: t("waYes") },
        { id: `care_n_${p.id}`, title: t("waNo") },
      ]);
      return null;
    }
  }
  const guess = guessCare(read);
  if (guess?.kind === "EXPENSE") return receipt; // a plain bill: the usual "Is this an expense?"
  // The person's own words under the photo describe the problem best; Neravu's description is the fallback.
  if (guess?.kind === "PROBLEM" && m.caption?.trim()) guess.title = m.caption.trim().slice(0, 200);
  const p = await newPending(m, s, { ...base, guess }, img);
  if (!(await askGuess(m.from, t, s.lang, s.ownerId, p.id, { ...base, guess }))) await askWhat(m.from, t, s.ownerId, p.id);
  return null;
}

/**
 * A typed message that is not Yes/No: "tank cleaning ho gaya 1500", "groceries 2000", "plumer 500". false when it is not about upkeep or money.
 * The category comes from the typed words themselves (plurals, spelling mistakes and Kannada / Telugu / Hindi words included), checked with the
 * reader when it is on. The person always sees the category in the question and can change it.
 */
export async function careText(m: Inbound, s: Sender, t: T): Promise<boolean> {
  const text = m.text?.trim() ?? "";
  if (text.length < 3) return false;
  let read: CareRead | null = null;
  let aiCategory: string | null = null;
  const ctx = await careContext(s.ownerId);
  // The quick way: an amount and a clear category word ("groceries 1500") that is not about one of this PG's services, checklists or
  // equipment and does not say something is broken. No need to wait for the reader: the question goes out at once.
  const quick = isQuickExpense(text, [...ctx.services.map((x) => x.title), ...ctx.checklists.map((x) => x.title), ...ctx.assets.map((x) => x.name)]);
  if (!quick && scanEnabled() && (await underLimit(s.ownerId))) {
    try {
      const res = await readCare({ text, ctx });
      read = res.read;
      aiCategory = res.receipt.category;
    } catch {
      read = null;
    }
  }
  await step(m.id, `care text: ${read?.kind ?? "not read"}`);
  const amount = read?.amount ?? amountIn(text);
  const typed = chooseCategory(aiCategory, `${text} ${read?.what ?? ""}`);
  // Money and a category in a few words ("groceries 1500") is an expense, even if the reader called it something else.
  const aboutWork = !!read && (read.kind === "broken" || !!read.serviceId || !!read.checklistId || !!read.assetId);
  const plainExpense = !!amount && (typed.category !== "Other" || read?.kind === "bill") && !aboutWork;
  if (!read && !plainExpense) return false;
  if (read && read.kind === "other" && !plainExpense) return false;
  const base: CareRead = read ?? { kind: "bill", what: null, amount, vendor: null, date: null, serviceId: null, checklistId: null, assetId: null, nextDate: null, dateKind: null };
  let guess: CareGuess = plainExpense ? { kind: "EXPENSE", amount, isBill: false } : guessCare({ ...base, kind: base.kind === "bill" ? "work" : base.kind });
  if (guess?.kind === "PROBLEM" && !guess.title) guess = { kind: "PROBLEM", title: text.slice(0, 200) };
  if (!guess && base.amount && base.kind === "bill") guess = { kind: "EXPENSE", amount: base.amount, isBill: false };
  const data: Pending = { read: base, receipt: null, guess, caption: text, category: typed.category, catSure: typed.sure };
  const p = await newPending(m, s, data, null);
  if (!(await askGuess(m.from, t, s.lang, s.ownerId, p.id, data))) await askWhat(m.from, t, s.ownerId, p.id);
  return true;
}

/** "Which category?": the likely ones first, then the usual ones, and a last row for "not an expense". */
async function askCategory(to: string, t: T, id: string, d: Pending) {
  const current = d.category ?? "Other";
  const options = categoryChoices(`${d.caption ?? ""} ${d.read?.what ?? ""} ${d.read?.vendor ?? ""}`, current, 9);
  await db.pendingCare.update({ where: { id }, data: { data: { ...d, catOptions: options } as unknown as Prisma.InputJsonValue } });
  const rows = [
    ...options.map((c, i) => ({ id: `care_k_${id}_${i}`, title: categoryText(t, c).slice(0, 24), description: categoryText(t, c).length > 24 ? categoryText(t, c).slice(0, 72) : undefined })),
    { id: `care_k_${id}_x`, title: t("wcCatSomethingElse") },
  ];
  await sendList(to, t("wcCatPick"), t("wcChoose"), rows);
}

/** A category row was tapped: ask again with it, so the person sees what will be saved. */
async function onCategoryPick(m: Inbound, s: Sender, t: T, id: string, pick: string): Promise<boolean> {
  const p = await claim(id, s, m.from);
  if (!p || p.status !== "ASK") return say(m.from, t("wcGone"));
  const d = p.data as unknown as Pending;
  if (pick === "x") {
    await askWhat(m.from, t, s.ownerId, id);
    return true;
  }
  const cat = d.catOptions?.[Number(pick)];
  if (!cat) return say(m.from, t("wcGone"));
  const next: Pending = { ...d, category: cat, catSure: true };
  await db.pendingCare.update({ where: { id }, data: { data: next as unknown as Prisma.InputJsonValue } });
  if (!(await askGuess(m.from, t, s.lang, s.ownerId, id, next))) await askWhat(m.from, t, s.ownerId, id);
  return true;
}

/** Waiting for a few words (what is broken) or an amount: this text is it. */
export async function careWaitingText(m: Inbound, s: Sender, t: T): Promise<boolean> {
  const p = await db.pendingCare.findFirst({
    where: { waFrom: m.from, ownerId: s.ownerId, status: "WAIT_TEXT", createdAt: { gte: new Date(Date.now() - 86400_000) } },
    orderBy: { createdAt: "desc" },
  });
  if (!p) return false;
  const d = p.data as unknown as Pending;
  const text = (m.text ?? "").trim();
  if (d.want === "amount") {
    const amt = amountIn(text);
    if (!amt) {
      await sendText(m.from, t("wcAskAmount"));
      return true;
    }
    return finish(m.from, s, t, p.id, { ...d, guess: { kind: "EXPENSE", amount: amt, isBill: d.read?.kind === "bill" } });
  }
  return finish(m.from, s, t, p.id, { ...d, guess: { kind: "PROBLEM", title: text.slice(0, 200) || (d.read?.what ?? "") } });
}

/** The most recent care question still open for this number, if newer than `than`. */
export async function latestCarePending(from: string, ownerId: string) {
  return db.pendingCare.findFirst({ where: { waFrom: from, ownerId, status: "ASK", createdAt: { gte: new Date(Date.now() - 86400_000) } }, orderBy: { createdAt: "desc" } });
}

/** Yes / No typed (not tapped) for the latest care question. */
export async function careYesNo(m: Inbound, s: Sender, t: T, pendingId: string, answer: "yes" | "no") {
  return careButton({ ...m, buttonId: `care_${answer === "yes" ? "y" : "n"}_${pendingId}` }, s, t);
}

/** A tapped button or list row. false when it is not one of ours. */
export async function careButton(m: Inbound, s: Sender, t: T): Promise<boolean> {
  const id = m.buttonId ?? "";
  let r: RegExpExecArray | null;
  if ((r = /^care_([ycns])_([a-z0-9]{10,40})$/.exec(id))) return onCareAnswer(m, s, t, r[1] as "y" | "c" | "n" | "s", r[2]);
  if ((r = /^care_p_([a-z0-9]{10,40})_(\d{1,2})$/.exec(id))) return onPick(m, s, t, r[1], Number(r[2]));
  if ((r = /^care_k_([a-z0-9]{10,40})_(\d{1,2}|x)$/.exec(id))) return onCategoryPick(m, s, t, r[1], r[2]);
  if ((r = /^care_pp_([a-z0-9]{10,40})_(\d{1,2})$/.exec(id))) return onPropertyPick(m, s, t, r[1], Number(r[2]));
  if (id === "ckstart") return startChecklist(m.from, s, t);
  if ((r = /^ckpick_([a-z0-9]{10,40})$/.exec(id))) return sendChecklist(m.from, s, t, r[1]);
  if ((r = /^cknext_([a-z0-9]{10,40})$/.exec(id))) return sendChecklist(m.from, s, t, r[1]);
  if ((r = /^cki_([a-z0-9]{10,40})_(\d{1,2})$/.exec(id))) return tickOne(m, s, t, r[1], Number(r[2]));
  if ((r = /^ckall_([a-z0-9]{10,40})$/.exec(id))) return tickAll(m, s, t, r[1]);
  if (id === "vendors") return sendVendors(m.from, s, t);
  if ((r = /^billnone_([a-z0-9]{10,40})$/.exec(id))) return billNone(m.from, s, t, r[1]);
  if (id === "cthank" || id === "cokbills" || id === "clog" || /^c(fix|open)_[a-z0-9]{10,40}$/.test(id)) return ownerButton(m.from, s, t, id);
  return false;
}

async function claim(id: string, s: Sender, from: string) {
  const p = await db.pendingCare.findFirst({ where: { id, ownerId: s.ownerId, waFrom: from }, select: { id: true, status: true, data: true, mime: true, image: true, at: true } });
  return p;
}

async function onCareAnswer(m: Inbound, s: Sender, t: T, a: "y" | "c" | "n" | "s", id: string): Promise<boolean> {
  const p = await claim(id, s, m.from);
  if (!p || (p.status !== "ASK" && !(a === "s" && p.status === "WAIT_TEXT"))) {
    await sendText(m.from, t("wcGone"));
    return true;
  }
  const d = p.data as unknown as Pending;
  if (a === "n") {
    await db.pendingCare.updateMany({ where: { id, status: p.status }, data: { status: "CANCELLED", image: null } });
    await sendText(m.from, t("wcCancelled"));
    return true;
  }
  if (a === "c") {
    if (d.guess?.kind === "EXPENSE") await askCategory(m.from, t, id, d);
    else await askWhat(m.from, t, s.ownerId, id);
    return true;
  }
  if (a === "s") return finish(m.from, s, t, id, { ...d, guess: { kind: "PROBLEM", title: d.read?.what ?? d.caption ?? "-" } });
  // Yes
  if (d.attachTo) {
    if (!(await db.pendingCare.updateMany({ where: { id, status: "ASK" }, data: { status: "DONE" } })).count) return say(m.from, t("wcGone"));
    let done: Awaited<ReturnType<typeof attachBill>> = null;
    try {
      done = p.image && p.mime ? await attachBill(s.ownerId, d.attachTo, { mime: p.mime, data: p.image, sha256: d.sha256 ?? "", phash: d.phash ?? "" }) : null;
    } catch (e) {
      // Nothing was saved: let them tap Yes again, and say so, instead of staying silent.
      console.error("WhatsApp care: could not attach the bill", e);
      await db.pendingCare.update({ where: { id }, data: { status: "ASK" } });
      return say(m.from, t("wcFailed"));
    }
    await db.pendingCare.update({ where: { id }, data: { image: null } });
    await sendText(m.from, done ? t("wcBillAttached", { title: done.title }) : t("wcGone"));
    return true;
  }
  return finish(m.from, s, t, id, d);
}

/** A PG row was tapped for an expense or problem that is waiting: remember it and save. */
async function onPropertyPick(m: Inbound, s: Sender, t: T, id: string, i: number): Promise<boolean> {
  const p = await claim(id, s, m.from);
  if (!p || (p.status !== "ASK" && p.status !== "WAIT_TEXT")) {
    await sendText(m.from, t("wcGone"));
    return true;
  }
  const d = p.data as unknown as Pending;
  const prop = await propertyAt(s.ownerId, d.propOptions, i, t);
  if (!prop) return say(m.from, t("wcGone"));
  return finish(m.from, s, t, id, { ...d, propertyId: prop.id, propertyName: prop.name });
}

async function onPick(m: Inbound, s: Sender, t: T, id: string, i: number): Promise<boolean> {
  const p = await claim(id, s, m.from);
  if (!p || p.status !== "ASK") {
    await sendText(m.from, t("wcGone"));
    return true;
  }
  const d = p.data as unknown as Pending;
  const code = d.options?.[i];
  if (!code) return say(m.from, t("wcGone"));
  const amount = d.read?.amount ?? null;
  const isBill = d.read?.kind === "bill";
  let guess: CareGuess = null;
  if (code.startsWith("h:")) guess = { kind: "HOUSEKEEPING", checklistId: code.slice(2) };
  else if (code.startsWith("s:")) guess = { kind: "SERVICE", jobId: code.slice(2), amount, isBill, nextDate: d.read?.dateKind === "service" ? d.read.nextDate : null };
  else if (code === "x") {
    if (!amount) {
      await db.pendingCare.update({ where: { id }, data: { status: "WAIT_TEXT", data: { ...d, want: "amount" } as unknown as Prisma.InputJsonValue } });
      await sendText(m.from, t("wcAskAmount"));
      return true;
    }
    guess = { kind: "EXPENSE", amount, isBill };
  } else if (code === "p") guess = { kind: "PROBLEM", title: d.caption?.trim() || "" };
  return finish(m.from, s, t, id, { ...d, guess });
}

/** Save the confirmed guess, reply with what happened, and tell the owner about problems. */
async function finish(to: string, s: Sender, t: T, id: string, d: Pending): Promise<boolean> {
  const g = d.guess;
  // A problem needs a few words first.
  if (g?.kind === "PROBLEM" && !g.title) {
    await db.pendingCare.update({ where: { id }, data: { status: "WAIT_TEXT", data: { ...d, want: "problem" } as unknown as Prisma.InputJsonValue } });
    await sendButtons(to, t("wcAskBroken"), [{ id: `care_s_${id}`, title: t("wcBtnSendAsIs") }]);
    return true;
  }
  // An expense or a problem belongs to a PG. With more than one, ask which (the last one used comes first), then carry on.
  if ((g?.kind === "EXPENSE" || g?.kind === "PROBLEM") && !d.propertyId && (await db.property.count({ where: { ownerId: s.ownerId } })) > 1) {
    const { list, last } = await propertyChoices(s.ownerId, s.staffId);
    const kept = await db.pendingCare.updateMany({ where: { id, status: { in: ["ASK", "WAIT_TEXT"] } }, data: { status: "ASK", data: { ...d, want: undefined, propOptions: list.map((x) => x.id) } as unknown as Prisma.InputJsonValue } });
    if (kept.count) {
      await stepLast(to, "asked which PG");
      await askProperty(to, t, `care_pp_${id}`, list, last);
    } else await sendText(to, t("wcGone"));
    return true;
  }
  const claimed = await db.pendingCare.updateMany({ where: { id, status: { in: ["ASK", "WAIT_TEXT"] } }, data: { status: "DONE" } });
  if (!claimed.count || !g) {
    await sendText(to, t("wcGone"));
    return true;
  }
  const p = await db.pendingCare.findUnique({ where: { id }, select: { image: true, mime: true, at: true } });
  const photo: PhotoIn | null = p?.image && p.mime && d.sha256 ? { mime: p.mime, data: p.image, sha256: d.sha256, phash: d.phash ?? "" } : null;
  const r = d.receipt;
  const input: SaveInput = {
    actor: actorOf(s),
    source: "WHATSAPP",
    at: p?.at ?? new Date(),
    kind: g.kind,
    photo,
    vendor: d.read?.vendor ?? null,
    billDate: d.read?.date ? parseDateInput(d.read.date) : null,
    note: g.kind === "PROBLEM" ? null : (d.caption?.slice(0, 300) ?? null),
  };
  if (g.kind === "SERVICE") Object.assign(input, { jobId: g.jobId, amount: g.amount, isBill: g.isBill, nextDate: g.nextDate ? parseDateInput(g.nextDate) : null });
  if (g.kind === "HOUSEKEEPING") Object.assign(input, { checklistId: g.checklistId });
  if (g.kind === "EQUIPMENT") Object.assign(input, { assetId: g.assetId, assetField: g.field, assetDate: parseDateInput(g.date) });
  if (g.kind === "PROBLEM") Object.assign(input, { title: g.title });
  if (d.propertyId && d.propertyId !== ALL_PG) input.propertyId = d.propertyId;
  if (g.kind === "EXPENSE") Object.assign(input, { amount: g.amount, isBill: g.isBill, category: d.category ?? r?.category ?? null, title: d.read?.what ?? r?.vendor ?? null });
  let saved: Awaited<ReturnType<typeof saveCare>>;
  try {
    saved = await saveCare(input);
  } catch (e) {
    // The entry was claimed above; give it back so the person can tap again, and tell them it did not save.
    console.error("WhatsApp care: could not save", e);
    await db.pendingCare.update({ where: { id }, data: { status: d.want === "amount" || d.want === "problem" ? "WAIT_TEXT" : "ASK" } });
    await sendText(to, t("wcFailed"));
    return true;
  }
  await db.pendingCare.update({ where: { id }, data: { image: null } });
  if ("error" in saved) {
    await stepLast(to, `care save failed: ${saved.error}`);
    await sendText(to, t("wcGone"));
    return true;
  }
  const exp = saved.expenseAdded ? (await db.careEntry.findUnique({ where: { id: saved.entryId }, select: { expenseId: true } }))?.expenseId : null;
  await stepLast(to, `care saved: ${saved.kind.toLowerCase()}${exp ? `, expense added ${saved.amount ?? ""}${await photoNote(exp)}` : ""}`);
  await replySaved(to, s, t, saved, d.propertyName);
  return true;
}

async function replySaved(to: string, s: Sender, t: T, v: Saved, forProp?: string) {
  const lang = s.lang;
  const owner = await ownerFirst(s.ownerId);
  const parts: string[] = [];
  if (v.kind === "SERVICE") {
    parts.push(t("wcSavedSvc", { title: v.title, time: clock(v.at), next: v.nextDue ? fmtDate(v.nextDue, lang) : "-" }));
    if (v.expenseAdded && v.amount) parts.push(t("wcExpAdded", { amt: rupees(v.amount) }));
    if (v.billNeeded) parts.push(t("wcNoBill"));
  } else if (v.kind === "EXPENSE") {
    parts.push(t("wcSavedExpense", { amt: rupees(v.amount ?? 0), time: clock(v.at) }));
    if (forProp) parts.push(t("wpFor", { prop: forProp }));
    if (v.billNeeded) parts.push(t("wcNoBill"));
  } else if (v.kind === "EQUIPMENT") {
    const e = await db.careEntry.findUnique({ where: { id: v.entryId }, select: { assetField: true } });
    parts.push(t("wcSavedEq", { title: v.title, what: t(e?.assetField === "warrantyUntil" ? "wcWarranty" : "wcAmc"), date: v.nextDue ? fmtDate(v.nextDue, lang) : "-" }));
  } else if (v.kind === "PROBLEM") {
    parts.push(t("wcProblemSent", { owner, time: clock(v.at) }));
    if (forProp) parts.push(t("wpFor", { prop: forProp }));
  }
  if (v.reused) parts.push(t("wcReused", { owner }));
  if (v.kind === "HOUSEKEEPING") {
    await sendButtons(to, t("wcSavedCk", { title: v.title, done: v.done ?? 0, total: v.total ?? 0 }) + (v.reused ? `\n${t("wcReused", { owner })}` : ""), ckButtons(t, await checklistIdOf(v.entryId)));
    return;
  }
  await sendText(to, parts.join("\n"));
  if (v.kind === "PROBLEM" && s.staffId) await alertProblem(s.ownerId, v.entryId);
}

const checklistIdOf = async (entryId: string) => (await db.careEntry.findUnique({ where: { id: entryId }, select: { checklistId: true } }))?.checklistId ?? "";
const ckButtons = (t: T, ckId: string) => [
  { id: `cknext_${ckId}`, title: t("wcTickNext") },
  { id: `ckall_${ckId}`, title: t("wcAllDone") },
];

// ---------- Owner alerts ----------

/** Tell the owner now: as a normal message with the photo when WhatsApp allows, else the alert template. */
export async function alertOwner(ownerId: string, text: string, opts: { complaintId?: string; photo?: { mime: string; data: Uint8Array } | null } = {}): Promise<SendResult> {
  const o = await db.owner.findUnique({ where: { id: ownerId }, select: { phone: true, language: true, businessName: true, name: true } });
  const to = o?.phone ? waNumber(o.phone) : null;
  if (!o || !to) return { ok: false, reason: "number", detail: "Owner has no WhatsApp number" };
  const t = makeT(o.language as Lang);
  if (await inWindow(o.phone)) {
    if (opts.photo) {
      const up = await uploadMedia(Buffer.from(opts.photo.data), opts.photo.mime, "photo.jpg");
      if (up.ok) await sendImage(to, up.id, text);
    }
    const buttons = opts.complaintId
      ? [
          { id: `cfix_${opts.complaintId}`, title: t("wcBtnFixed") },
          { id: `copen_${opts.complaintId}`, title: t("wcBtnOpen") },
        ]
      : [{ id: "clog", title: t("wcBtnLog") }];
    return sendButtons(to, opts.photo ? t("wcWhatNext") : text, buttons);
  }
  return sendTemplate({ phone: o.phone!, template: careTemplates().alert, language: o.language, params: [o.businessName ?? o.name, text] });
}

export async function alertProblem(ownerId: string, entryId: string) {
  return inFlow("owner-problem", async () => {
  const e = await db.careEntry.findUnique({ where: { id: entryId }, select: { title: true, byName: true, complaintId: true, photos: { select: { mime: true, data: true }, take: 1 } } });
  if (!e) return;
  const o = await db.owner.findUnique({ where: { id: ownerId }, select: { language: true } });
  const t = makeT((o?.language ?? "en") as Lang);
  await alertOwner(ownerId, t("wcAlertProblem", { name: e.byName, title: e.title }), { complaintId: e.complaintId ?? undefined, photo: e.photos[0] ?? null });
  });
}

// ---------- Checklists ----------

async function startChecklist(to: string, s: Sender, t: T): Promise<boolean> {
  const cks = await db.checklist.findMany({ where: { ownerId: s.ownerId, active: true }, select: { id: true, title: true }, orderBy: { createdAt: "asc" }, take: 10 });
  if (!cks.length) return say(to, t("wcCkNone"));
  if (cks.length === 1) return sendChecklist(to, s, t, cks[0].id);
  await sendList(to, t("wcCkPick"), t("wcChoose"), cks.map((c) => ({ id: `ckpick_${c.id}`, title: c.title, description: c.title.length > 24 ? c.title : undefined })));
  return true;
}

async function sendChecklist(to: string, s: Sender, t: T, ckId: string): Promise<boolean> {
  const c = await db.checklist.findFirst({ where: { id: ckId, ownerId: s.ownerId, active: true } });
  if (!c) return say(to, t("wcGone"));
  const run = await db.checklistRun.findUnique({ where: { checklistId_period: { checklistId: c.id, period: periodFor(c.frequency, today()) } } });
  const done = new Set(run?.doneItems ?? []);
  const left = c.items.map((item, i) => ({ item, i })).filter((x) => !done.has(x.item));
  if (!left.length) return say(to, t("wcCkDone", { title: c.title, total: c.items.length, owner: await ownerFirst(s.ownerId) }));
  const rows = [
    ...left.slice(0, 9).map((x) => ({ id: `cki_${c.id}_${x.i}`, title: x.item, description: x.item.length > 24 ? x.item : undefined })),
    { id: `ckall_${c.id}`, title: t("wcAllDone") },
  ];
  await sendList(to, t("wcCkList", { done: c.items.length - left.length, total: c.items.length }), c.title, rows);
  return true;
}

async function tickOne(m: Inbound, s: Sender, t: T, ckId: string, i: number): Promise<boolean> {
  const c = await db.checklist.findFirst({ where: { id: ckId, ownerId: s.ownerId, active: true }, select: { items: true } });
  const item = c?.items[i];
  if (!item) return say(m.from, t("wcGone"));
  const r = await tickItems(actorOf(s), ckId, [item], true, "WHATSAPP", at(m));
  if (!r) return say(m.from, t("wcGone"));
  if (!r.left.length) return say(m.from, t("wcCkDone", { title: r.title, total: r.total, owner: await ownerFirst(s.ownerId) }));
  await sendButtons(m.from, t("wcTicked", { item, time: clock(at(m)), done: r.done, total: r.total }), ckButtons(t, ckId));
  return true;
}

async function tickAll(m: Inbound, s: Sender, t: T, ckId: string): Promise<boolean> {
  const r = await tickItems(actorOf(s), ckId, "all", true, "WHATSAPP", at(m));
  if (!r) return say(m.from, t("wcGone"));
  await sendText(m.from, t("wcCkDone", { title: r.title, total: r.total, owner: await ownerFirst(s.ownerId) }));
  return true;
}

// ---------- Vendors, bills, owner buttons ----------

async function sendVendors(to: string, s: Sender, t: T): Promise<boolean> {
  const owner = await db.owner.findUnique({ where: { id: s.ownerId }, select: { businessName: true, name: true } });
  const jobs = await db.recurringJob.findMany({ where: { ownerId: s.ownerId, active: true, everyDays: { gt: 0 } }, select: { id: true, title: true, nextDue: true, remindDays: true, vendorName: true, vendorPhone: true } });
  const lines = jobsToMention(jobs, today())
    .filter((x) => x.j.vendorPhone)
    .map(({ j }) => {
      const text = vendorMessage({ vendor: j.vendorName, service: j.title, pg: owner?.businessName ?? owner?.name ?? "", date: fmtDate(j.nextDue, "en") });
      return `${j.title}${j.vendorName ? ` · ${j.vendorName}` : ""}\nhttps://wa.me/${whatsappNumber(j.vendorPhone!)}?text=${encodeURIComponent(text)}`;
    });
  await sendText(to, lines.length ? `${t("wcVendorsHead")}\n\n${lines.join("\n\n")}` : t("wcVendorsNone"));
  return true;
}

async function billNone(to: string, s: Sender, t: T, entryId: string): Promise<boolean> {
  await db.careEntry.updateMany({ where: { id: entryId, ownerId: s.ownerId, billState: "NEEDED" }, data: { billState: "NOT_GIVEN" } });
  await sendText(to, t("wcBillNone", { owner: await ownerFirst(s.ownerId) }));
  return true;
}

/** Thank, OK the no-bill items, open the care log, mark a problem fixed. Only for the owner. */
async function ownerButton(to: string, s: Sender, t: T, id: string): Promise<boolean> {
  if (s.staffId) return say(to, t("wcGone"));
  const origin = await appOrigin();
  if (id === "cthank") {
    const since = today();
    const sinceUtc = new Date(since.getTime() - 5.5 * 3600_000);
    const staff = await db.careEntry.findMany({ where: { ownerId: s.ownerId, staffId: { not: null }, at: { gte: sinceUtc } }, select: { staffId: true }, distinct: ["staffId"] });
    const people = await db.staff.findMany({ where: { id: { in: staff.map((x) => x.staffId!) }, active: true }, select: { id: true, name: true, phone: true } });
    if (!people.length) return say(to, t("wcThanksNone"));
    for (const p of people) {
      const sent = (await inWindow(p.phone)) ? await sendText(waNumber(p.phone)!, t("wcThanks", { owner: s.name.split(" ")[0] })) : { ok: false };
      // Not allowed to message them right now: it goes in tomorrow's morning list instead.
      if (!sent.ok) await db.careNotice.upsert({ where: { key: `thanks:${p.id}:${since.toISOString().slice(0, 10)}` }, create: { key: `thanks:${p.id}:${since.toISOString().slice(0, 10)}` }, update: {} });
    }
    await sendText(to, t("wcThanksSent", { names: people.map((p) => p.name.split(" ")[0]).join(", ") }));
    return true;
  }
  if (id === "cokbills") {
    const r = await db.careEntry.updateMany({ where: { ownerId: s.ownerId, billState: { in: ["NEEDED", "NOT_GIVEN"] } }, data: { billState: "OK" } });
    await sendText(to, t("wcOkBills", { n: r.count }));
    return true;
  }
  if (id === "clog") return say(to, t("wcLogLink", { url: `${origin}/maintenance?tab=done` }));
  const fix = /^cfix_(.+)$/.exec(id);
  if (fix) {
    await db.complaint.updateMany({ where: { id: fix[1], ownerId: s.ownerId }, data: { status: "CLOSED", resolvedAt: new Date() } });
    await sendText(to, t("wcFixed"));
    return true;
  }
  await sendText(to, t("wcLogLink", { url: `${origin}/complaints` }));
  return true;
}

/** After a WhatsApp bill becomes an expense, keep it in the care log too (with the bill as proof). */
export async function logExpenseEntry(o: { ownerId: string; staffId: string | null; byName: string; expenseId: string; amount: number; vendor: string | null; title: string; at: Date }) {
  const e = await db.expense.findUnique({ where: { id: o.expenseId }, select: { propertyId: true } });
  await db.careEntry.create({
    data: {
      ownerId: o.ownerId,
      propertyId: e?.propertyId ?? null,
      kind: "EXPENSE",
      title: o.title.slice(0, 120),
      at: o.at,
      byName: o.byName,
      staffId: o.staffId,
      source: "WHATSAPP",
      proof: "BILL",
      amount: o.amount,
      vendor: o.vendor,
      expenseId: o.expenseId,
    },
  });
}

/** For the morning list: yesterday's thanks waiting for this caretaker. */
export async function pendingThanks(staffId: string, asOf: Date) {
  const y = addDays(asOf, -1).toISOString().slice(0, 10);
  return !!(await db.careNotice.findUnique({ where: { key: `thanks:${staffId}:${y}` } }));
}
