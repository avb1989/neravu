import "server-only";
import { db } from "./db";
import { asLang, makeT, type Lang } from "./i18n";
import { fmtDate, rupees } from "./format";
import { addDays, diffDays, today } from "./dates";
import { periodFor } from "./upkeep";
import { ASSET_REMIND_DAYS, BILL_ASKS, LATE_ALERT_DAYS, MISSED_ALERT_DAYS, clock, daysLate, joinLines, jobsToMention, missedInARow } from "./care-rules";
import { careTemplates, sendButtons, sendTemplate, sendText, type SendResult } from "./whatsapp";
import { waNumber } from "./whatsapp-utils";
import { alertOwner, inWindow, pendingThanks } from "./wa-care";
import { cashPosition, caretakerCash, earnedIn } from "./money";
import { syncTasks } from "./tasks";
import { bankCheckNudge, cashBookNudge, electricityNudge, heldCashNudge, leadFollowUpNudge, monthSummaryNudge } from "./owner-nudges";
import { visibleKind } from "./tasks-rules";
import { summarize, taskState } from "./tasks-rules";
import { inFlow } from "./wa-flow-context";

// The daily care messages: the morning list of jobs (caretakers), one 6 PM reminder for what is left
// (caretakers), the 8 PM care report (owner), and alerts when a job slips (owner). Each goes at most once
// a day per person (CareNotice), so a retried run never sends twice.

export type Slot = "morning" | "evening" | "report" | "night";
type T = ReturnType<typeof makeT>;

const ownerSelect = {
  id: true,
  name: true,
  phone: true,
  language: true,
  businessName: true,
  careMorning: true,
  careReport: true,
  createdAt: true,
} as const;
type OwnerRow = { id: string; name: string; phone: string | null; language: string; businessName: string | null; careMorning: boolean; careReport: boolean; createdAt: Date };

/** Start of the given IST calendar day, as a real instant. */
const dayStart = (d: Date) => new Date(d.getTime() - 5.5 * 3600_000);
const first = (n: string) => n.split(" ")[0];

async function once(key: string): Promise<boolean> {
  return !(await db.careNotice.findUnique({ where: { key } }));
}
const mark = (key: string) => db.careNotice.upsert({ where: { key }, create: { key }, update: {} });

/** Send a list of lines with buttons: a normal message when WhatsApp allows, else the approved template. */
async function sendLines(o: {
  phone: string;
  lang: Lang;
  head: string;
  lines: string[];
  template: string;
  params: (joined: string) => string[];
  buttons: { id: string; title: string }[];
  templateButtons: string[];
}): Promise<SendResult> {
  const to = waNumber(o.phone);
  if (!to) return { ok: false, reason: "number", detail: "bad number" };
  if (await inWindow(o.phone)) {
    const text = `${o.head}\n${o.lines.map((l) => `• ${l}`).join("\n")}`;
    return o.buttons.length ? sendButtons(to, text, o.buttons) : sendText(to, text);
  }
  return sendTemplate({ phone: o.phone, template: o.template, language: o.lang, params: o.params(joinLines(o.lines)), buttons: o.templateButtons });
}

type Ctx = Awaited<ReturnType<typeof load>>;

async function load(owner: OwnerRow, asOf: Date) {
  const [staff, things, checklists] = await Promise.all([
    db.staff.findMany({ where: { ownerId: owner.id, active: true }, select: { id: true, name: true, phone: true } }),
    db.recurringJob.findMany({
      where: { ownerId: owner.id, active: true },
      select: { id: true, title: true, nextDue: true, remindDays: true, vendorName: true, vendorPhone: true, lastDone: true, everyDays: true, warrantyUntil: true, amcUntil: true },
    }),
    db.checklist.findMany({ where: { ownerId: owner.id, active: true }, select: { id: true, title: true, items: true, frequency: true, createdAt: true } }),
  ]);
  // Things with a regular service get due-date reminders; machines' warranty / contract dates get renewal ones.
  const jobs = things.filter((j) => j.everyDays > 0);
  const assets = things.filter((j) => j.warrantyUntil || j.amcUntil).map((j) => ({ id: j.id, name: j.title, warrantyUntil: j.warrantyUntil, amcUntil: j.amcUntil }));
  const runs = await db.checklistRun.findMany({
    where: { checklistId: { in: checklists.map((c) => c.id) }, period: { gte: addDays(asOf, -14) } },
    select: { checklistId: true, period: true, doneItems: true },
  });
  const runFor = (ckId: string, period: Date) => runs.find((r) => r.checklistId === ckId && r.period.getTime() === period.getTime());
  const doneCount = (c: { id: string; items: string[]; frequency: string }, day: Date) => {
    const r = runFor(c.id, periodFor(c.frequency, day));
    return c.items.filter((i) => r?.doneItems.includes(i)).length;
  };
  return { staff, jobs, checklists, assets, runs, doneCount };
}

function jobLine(t: T, j: Ctx["jobs"][number], asOf: Date) {
  const vendor = j.vendorName ? ` ${j.vendorName}${j.vendorPhone ? ` ${j.vendorPhone}` : ""}` : "";
  const late = daysLate(j.nextDue, asOf);
  if (late > 0) return t("wcLnLate", { title: j.title, n: late, vendor });
  if (late === 0) return t("wcLnDue", { title: j.title, vendor });
  return t("wcLnSoon", { title: j.title, n: -late, vendor });
}

/** Morning: today's jobs to each caretaker (or to the owner, if there is no caretaker). */
async function morning(owner: OwnerRow, asOf: Date, c: Ctx, t: T): Promise<number> {
  return inFlow("staff-morning", async () => {
  if (!owner.careMorning) return 0;
  const lang = asLang(owner.language);
  const people = c.staff.length ? c.staff.map((s) => ({ ...s, staffId: s.id as string | null })) : owner.phone ? [{ id: owner.id, name: owner.name, phone: owner.phone, staffId: null }] : [];
  const ckLines = c.checklists
    .filter((k) => k.frequency === "DAILY" || doneLeft(c, k, asOf) > 0)
    .map((k) => t("wcLnCk", { title: k.title, n: k.items.length }));
  const jobLines = jobsToMention(c.jobs, asOf).map(({ j }) => jobLine(t, j, asOf));
  // Today's task list is made now, so it is ready (and the owner's evening report counts from it).
  const taskCount = (await syncTasks(owner.id, asOf)).filter((x) => x.status === "OPEN" && visibleKind(x.kind, { staff: true, finance: false })).length;
  let sent = 0;
  for (const p of people) {
    const key = `morning:${p.id}:${asOf.toISOString().slice(0, 10)}`;
    if (!(await once(key))) continue;
    const bills = await db.careEntry.findMany({
      where: { ownerId: owner.id, staffId: p.staffId, billState: "NEEDED", billAsks: { lt: BILL_ASKS }, at: { lt: dayStart(asOf) } },
      select: { id: true, title: true, amount: true, vendor: true, at: true },
      orderBy: { at: "asc" },
      take: 5,
    });
    const photos = await db.careEntry.findMany({ where: { ownerId: owner.id, staffId: p.staffId, photoAsked: true }, select: { id: true, title: true }, take: 5 });
    const thanks = p.staffId ? await pendingThanks(p.staffId, asOf) : false;
    const lines = [
      ...(taskCount ? [t("tkWaMorning", { n: taskCount })] : []),
      ...ckLines,
      ...jobLines,
      ...bills.map((b) => t("wcLnBill", { title: b.title, amt: b.amount ? rupees(b.amount) : "-", vendor: b.vendor ? ` · ${b.vendor}` : "", date: fmtDate(today(b.at), lang) })),
      ...photos.map((x) => t("wcLnPhoto", { owner: first(owner.name), title: x.title })),
      ...(thanks ? [t("wcLnThanks", { owner: first(owner.name) })] : []),
    ];
    if (!lines.length) continue;
    const buttons = [
      ...(c.checklists.length ? [{ id: "ckstart", title: t("wcBtnStartCk") }] : []),
      ...(c.jobs.some((j) => j.vendorPhone) && jobLines.length ? [{ id: "vendors", title: t("wcBtnVendors") }] : []),
      ...(bills.length === 1 ? [{ id: `billnone_${bills[0].id}`, title: t("wcBtnNoBill") }] : []),
    ].slice(0, 3);
    const r = await sendLines({
      phone: p.phone,
      lang,
      head: `${t("wcMorningHead", { name: first(p.name), pg: owner.businessName ?? owner.name })}`,
      lines: [...lines, t("wcSendPhoto")],
      template: careTemplates().jobs,
      params: (joined) => [first(p.name), owner.businessName ?? owner.name, joined],
      buttons,
      templateButtons: ["ckstart", "vendors"],
    });
    if (!r.ok) {
      console.error(`Care morning list not sent (${r.reason}): ${r.detail}`);
      continue;
    }
    sent++;
    await mark(key);
    if (bills.length) await db.careEntry.updateMany({ where: { id: { in: bills.map((b) => b.id) } }, data: { billAsks: { increment: 1 } } });
    if (photos.length) await db.careEntry.updateMany({ where: { id: { in: photos.map((x) => x.id) } }, data: { photoAsked: false } });
  }
  return sent;
  });
}

const doneLeft = (c: Ctx, k: Ctx["checklists"][number], day: Date) => k.items.length - c.doneCount(k, day);

/** Morning alerts to the owner: a service now 3 days late, a daily checklist missed 3 days in a row. */
async function alerts(owner: OwnerRow, asOf: Date, c: Ctx, t: T): Promise<number> {
  return inFlow("owner-late", async () => {
  const pg = owner.businessName ?? owner.name;
  const out: { key: string; text: string }[] = [];
  for (const j of c.jobs) {
    const late = daysLate(j.nextDue, asOf);
    if (late >= LATE_ALERT_DAYS) out.push({ key: `late:${j.id}:${j.nextDue.toISOString().slice(0, 10)}`, text: t("wcAlertLate", { title: j.title, n: late, pg }) });
  }
  for (const k of c.checklists.filter((x) => x.frequency === "DAILY")) {
    const done = new Set(
      c.runs.filter((r) => r.checklistId === k.id && k.items.every((i) => r.doneItems.includes(i))).map((r) => r.period.toISOString().slice(0, 10)),
    );
    // Alert on the day the run of misses reaches 3, not again while it continues.
    const since = today(k.createdAt);
    if (missedInARow(done, asOf, MISSED_ALERT_DAYS, since) && !missedInARow(done, asOf, MISSED_ALERT_DAYS + 1, since)) {
      out.push({ key: `missed:${k.id}:${asOf.toISOString().slice(0, 10)}`, text: t("wcAlertMissed", { title: k.title, n: MISSED_ALERT_DAYS, pg }) });
    }
  }
  let sent = 0;
  for (const a of out) {
    if (!(await once(a.key))) continue;
    const r = await alertOwner(owner.id, a.text);
    if (r.ok) {
      sent++;
      await mark(a.key);
    }
  }
  return sent;
  });
}

/** 6 PM: what is still left today, to each caretaker. Only if something is left. */
async function evening(owner: OwnerRow, asOf: Date, c: Ctx, t: T): Promise<number> {
  return inFlow("staff-evening", async () => {
  if (!owner.careMorning) return 0;
  const lang = asLang(owner.language);
  const openTasks = (await syncTasks(owner.id, asOf)).filter((x) => x.status === "OPEN" && visibleKind(x.kind, { staff: true, finance: false })).length;
  const lines = [
    ...(openTasks ? [t("tkWaNudge", { n: openTasks })] : []),
    ...c.checklists.filter((k) => k.frequency === "DAILY" && doneLeft(c, k, asOf) > 0).map((k) => t("wcLnCkLeft", { title: k.title, left: doneLeft(c, k, asOf), total: k.items.length })),
    ...c.jobs.filter((j) => daysLate(j.nextDue, asOf) >= 0 && !(j.lastDone && j.lastDone.getTime() === asOf.getTime())).map((j) => jobLine(t, j, asOf)),
  ];
  if (!lines.length) return 0;
  const people = c.staff.length ? c.staff : owner.phone ? [{ id: owner.id, name: owner.name, phone: owner.phone }] : [];
  let sent = 0;
  for (const p of people) {
    const key = `evening:${p.id}:${asOf.toISOString().slice(0, 10)}`;
    if (!(await once(key))) continue;
    const r = await sendLines({
      phone: p.phone,
      lang,
      head: t("wcEveningHead", { name: first(p.name), pg: owner.businessName ?? owner.name }),
      lines,
      template: careTemplates().jobs,
      params: (joined) => [first(p.name), owner.businessName ?? owner.name, joined],
      buttons: c.checklists.length ? [{ id: "ckstart", title: t("wcBtnStartCk") }] : [],
      templateButtons: ["ckstart", "vendors"],
    });
    if (r.ok) {
      sent++;
      await mark(key);
    } else console.error(`Care 6 PM list not sent (${r.reason}): ${r.detail}`);
  }
  return sent;
  });
}

/** The lines of today's care report for the owner. Empty when there is nothing worth saying. */
export async function reportLines(owner: OwnerRow, asOf: Date, c: Ctx, t: T): Promise<{ head: string; lines: string[]; staffWorked: boolean; noBill: number }> {
  const lang = asLang(owner.language);
  const from = dayStart(asOf);
  const entries = await db.careEntry.findMany({
    where: { ownerId: owner.id, at: { gte: from, lt: addDays(from, 1) } },
    select: { kind: true, title: true, amount: true, proof: true, billState: true, at: true, byName: true, staffId: true, reusedPhoto: true, assetField: true, assetId: true, _count: { select: { photos: true } } },
    orderBy: { at: "asc" },
  });
  const lines: string[] = [];
  let news = false;
  // Housekeeping: every daily checklist, done or not.
  for (const k of c.checklists) {
    if (k.frequency !== "DAILY" && !entries.some((e) => e.kind === "HOUSEKEEPING" && e.title === k.title)) continue;
    const done = c.doneCount(k, asOf);
    const e = entries.find((x) => x.kind === "HOUSEKEEPING" && x.title === k.title);
    const photos = e?._count.photos ?? 0;
    lines.push(t("wcRptCk", { mark: done >= k.items.length ? "✓" : "✗", title: k.title, done, total: k.items.length, photos: photos ? t("wcRptPhotos", { n: photos }) : "" }));
    if (done) news = true;
  }
  const proof = (e: (typeof entries)[number]) =>
    e.billState === "NEEDED" ? t("wcPfNoBill") : e.proof === "BILL" ? t("wcPfBill") : e.proof === "PHOTO" ? t("wcPfPhoto") : t("wcPfTap");
  for (const e of entries.filter((x) => x.kind === "SERVICE")) {
    lines.push(t("wcRptSvc", { title: e.title, amt: e.amount ? ` · ${rupees(e.amount)}` : "", proof: proof(e) }));
    news = true;
  }
  const bills = entries.filter((x) => x.kind === "EXPENSE");
  if (bills.length) {
    lines.push(t("wcRptBills", { n: bills.length, amt: rupees(bills.reduce((s, x) => s + (x.amount ?? 0), 0)) }));
    news = true;
  }
  for (const e of entries.filter((x) => x.kind === "EQUIPMENT")) {
    const a = c.assets.find((x) => x.id === e.assetId);
    const d = a && e.assetField === "warrantyUntil" ? a.warrantyUntil : a?.amcUntil;
    lines.push(t("wcRptEq", { title: e.title, what: t(e.assetField === "warrantyUntil" ? "wcWarranty" : "wcAmc"), date: d ? fmtDate(d, lang) : "-" }));
    news = true;
  }
  for (const e of entries.filter((x) => x.kind === "PROBLEM")) {
    lines.push(t("wcRptProblem", { title: e.title, time: clock(e.at) }));
    news = true;
  }
  for (const e of entries.filter((x) => x.reusedPhoto)) lines.push(t("wcRptReused", { title: e.title }));
  for (const j of c.jobs) {
    const late = daysLate(j.nextDue, asOf);
    if (late >= 1) {
      lines.push(t("wcRptLate", { title: j.title, n: late }));
      news = true;
    }
  }
  const noBill = await db.careEntry.findMany({
    where: { ownerId: owner.id, OR: [{ billState: "NOT_GIVEN" }, { billState: "NEEDED", billAsks: { gte: BILL_ASKS } }] },
    select: { title: true, amount: true },
    take: 5,
  });
  for (const b of noBill) {
    lines.push(t("wcRptNoBill", { title: b.title, amt: b.amount ? rupees(b.amount) : "" }));
    news = true;
  }
  for (const a of c.assets) {
    for (const [field, d] of [["warranty", a.warrantyUntil], ["amc", a.amcUntil]] as const) {
      if (!d) continue;
      const days = diffDays(d, asOf);
      if (!ASSET_REMIND_DAYS.includes(days)) continue;
      lines.push(t("wcRptAsset", { name: a.name, what: t(field === "warranty" ? "wcWarranty" : "wcAmc"), when: days === 0 ? t("wcToday") : t("wcInDays", { n: days }) }));
      news = true;
    }
  }
  for (const { j, d } of jobsToMention(c.jobs, asOf)) if (d.state === "soon") lines.push(t("wcRptSoon", { title: j.title, n: d.days }));
  const names = [...new Set(entries.filter((e) => e.staffId).map((e) => first(e.byName)))];
  const head = t("wcRptHead", { pg: owner.businessName ?? owner.name, by: names.length ? t("wcRptBy", { names: names.join(", ") }) : "" });
  return { head, lines: news ? lines : [], staffWorked: names.length > 0, noBill: noBill.length };
}

/** The first lines of the 8 PM message: how the day's jobs went, and which ones were not done or skipped (with the reason). */
export async function taskLines(owner: OwnerRow, asOf: Date, t: T, now = new Date()): Promise<string[]> {
  const rows = await syncTasks(owner.id, asOf, now);
  if (!rows.length) return [];
  const s = summarize(rows, now);
  const name = (r: (typeof rows)[number]) => t(`tk_${r.kind}` as Parameters<T>[0], { ...(r.params as Record<string, string | number>), amt: rupees(Number((r.params as Record<string, number>)?.amt ?? 0)) });
  const lines = [t("tkWaHead", { done: s.done, total: s.total }), t("tkWaDetail", { late: s.late, skipped: s.skipped, missed: s.open })];
  for (const r of rows.filter((x) => taskState(x, now) === "late" || x.status === "OPEN").slice(0, 3)) lines.push(t("tkWaMissed", { title: name(r) }));
  for (const r of rows.filter((x) => x.status === "SKIPPED").slice(0, 3)) lines.push(t("tkWaSkipped", { title: name(r), reason: t(`tkReason_${r.skipReason}` as Parameters<T>[0]) }));
  return lines;
}

/** The money lines of the 8 PM message: today's takings and spending, cash in hand, who holds cash, month profit. */
export async function moneyLines(owner: OwnerRow, asOf: Date, t: T): Promise<string[]> {
  const to = addDays(asOf, 1);
  const monthStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), 1));
  const [pos, held, inToday, outToday, closed, monthIn, monthOut] = await Promise.all([
    cashPosition(owner.id, asOf),
    caretakerCash(owner.id, asOf),
    earnedIn(owner.id, asOf, to),
    db.expense.aggregate({ where: { ownerId: owner.id, spentOn: { gte: asOf, lt: to } }, _sum: { amount: true } }),
    db.dayClose.findUnique({ where: { ownerId_day: { ownerId: owner.id, day: asOf } } }),
    earnedIn(owner.id, monthStart, to),
    db.expense.aggregate({ where: { ownerId: owner.id, spentOn: { gte: monthStart, lt: to } }, _sum: { amount: true } }),
  ]);
  const tIn = inToday.earned;
  const tOut = outToday._sum.amount ?? 0;
  const heldTotal = held.reduce((n, h) => n + h.amount, 0);
  if (!tIn && !tOut && !heldTotal && !pos.lines.length) return [];
  const lines: string[] = [];
  if (tIn || tOut) lines.push(t("mnWaToday", { inAmt: rupees(tIn), out: rupees(tOut) }));
  lines.push(t("mnWaCash", { amt: rupees(pos.expected) }));
  for (const h of held.slice(0, 2)) lines.push(t(h.oldestDays >= 3 ? "mnWaHeldOld" : "mnWaHeld", { name: first(h.name), amt: rupees(h.amount), n: h.oldestDays }));
  if (!closed && (pos.cashIn || pos.cashOut)) lines.push(t("mnWaNotClosed"));
  lines.push(t("mnWaProfit", { amt: rupees(monthIn.earned - (monthOut._sum.amount ?? 0)) }));
  return lines;
}

/** 8 PM: the owner's care report, skipped on quiet days. */
async function report(owner: OwnerRow, asOf: Date, c: Ctx, t: T): Promise<number> {
  return inFlow("owner-report", async () => {
  if (!owner.careReport || !owner.phone) return 0;
  const key = `report:${owner.id}:${asOf.toISOString().slice(0, 10)}`;
  if (!(await once(key))) return 0;
  const r = await reportLines(owner, asOf, c, t);
  // Money first: it is what the owner opens the message for.
  const money = [...(await taskLines(owner, asOf, t)), ...(await moneyLines(owner, asOf, t))];
  if (money.length) {
    r.lines = [...money, ...r.lines];
  }
  if (!r.lines.length) return 0;
  const buttons = [
    ...(r.staffWorked ? [{ id: "cthank", title: t("wcBtnThank") }] : []),
    ...(r.noBill ? [{ id: "cokbills", title: t("wcBtnOkBills") }] : []),
    { id: "clog", title: t("wcBtnLog") },
  ];
  const res = await sendLines({
    phone: owner.phone,
    lang: asLang(owner.language),
    head: r.head,
    lines: r.lines,
    template: careTemplates().report,
    params: (joined) => [r.head, joined],
    buttons,
    templateButtons: ["cthank", "cokbills", "clog"],
  });
  if (!res.ok) {
    console.error(`Care report not sent (${res.reason}): ${res.detail}`);
    return 0;
  }
  await mark(key);
  return 1;
  });
}

/** Run one daily slot for every owner. */
export async function runCare(slot: Slot, now = new Date()): Promise<{ owners: number; sent: number }> {
  const asOf = today(now);
  // Money nudges go to every owner; the care messages only to owners who have them switched on.
  const owners = await db.owner.findMany({ where: slot === "report" ? { careReport: true } : {}, select: ownerSelect });
  let sent = 0;
  for (const o of owners) {
    try {
      if (slot === "night") {
        sent += await cashBookNudge(o, asOf);
        continue;
      }
      if (slot === "morning") sent += (await heldCashNudge(o, asOf)) + (await monthSummaryNudge(o, asOf)) + (await electricityNudge(o, asOf)) + (await leadFollowUpNudge(o, asOf)) + (await bankCheckNudge(o, asOf));
      if (slot !== "report" && !o.careMorning) continue;
      const c = await load(o, asOf);
      // The 8 PM message also carries the money lines, so it goes out even when there is no care to report.
      if (slot !== "report" && !c.jobs.length && !c.checklists.length && !c.assets.length) continue;
      const t = makeT(asLang(o.language));
      if (slot === "morning") sent += (await morning(o, asOf, c, t)) + (await alerts(o, asOf, c, t));
      else if (slot === "evening") sent += await evening(o, asOf, c, t);
      else sent += await report(o, asOf, c, t);
    } catch (e) {
      console.error(`Care ${slot} failed for one owner:`, (e as Error).message);
    }
  }
  return { owners: owners.length, sent };
}
