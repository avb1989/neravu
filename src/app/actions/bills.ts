"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCapActor } from "@/lib/auth";
import { addDays, parseDateInput, today } from "@/lib/dates";
import { int, optStr, str } from "@/lib/forms";
import { EXPENSE_CATEGORIES, fmtDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { afterPayment, isBillEvery } from "@/lib/bills";
import { tellExpense } from "@/lib/money-alerts";
import { tooManyKey } from "@/lib/throttle";
import { normalizeBill } from "@/lib/image-hash";
import { ScanError, scanEnabled } from "@/lib/receipt-ai";
import { readBillDocument } from "@/lib/bill-ai";
import { firstDue, matchBill, type BillRead } from "@/lib/bill-read";
import type { FormState } from "@/components/action-form";

// Everyone who may fix or delete expenses may look after the bills (owner, manager, accountant, co-owner).
const CAP = "expenses.manage" as const;

async function ownedBill(ownerId: string, id: string) {
  return db.bill.findFirst({ where: { id, ownerId } });
}

type BillFields = { name: string; category: string; everyMonths: number; amount: number; nextDue: Date; remindDays: number; propertyId: string | null; note: string | null; periodStart: Date | null; periodEnd: Date | null };

/** The bill form, checked. Shared by adding by hand and adding from a photo. */
async function billFields(ownerId: string, fd: FormData, t: Awaited<ReturnType<typeof getT>>["t"]): Promise<{ error: string } | { data: BillFields }> {
  const name = str(fd, "name").slice(0, 80);
  if (name.length < 2) return { error: t("billErrName") };
  const category = str(fd, "category");
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) return { error: t("errCategory") };
  const every = int(fd, "everyMonths") ?? 1;
  if (!isBillEvery(every)) return { error: t("billErrEvery") };
  const amount = int(fd, "amount") ?? 0;
  if (amount < 0 || amount > 10_000_000) return { error: t("errAmount") };
  const nextDue = parseDateInput(str(fd, "nextDue"));
  if (!nextDue) return { error: t("billErrDate") };
  const remindDays = Math.min(60, Math.max(0, int(fd, "remindDays") ?? 7));
  const propertyId = optStr(fd, "propertyId");
  if (propertyId && !(await db.property.findFirst({ where: { id: propertyId, ownerId }, select: { id: true } }))) return { error: t("errPropertyNotFound") };
  // The billing period: both dates or neither, the end not before the start.
  const ps = parseDateInput(str(fd, "periodStart"));
  const pe = parseDateInput(str(fd, "periodEnd"));
  if ((ps && !pe) || (!ps && pe) || (ps && pe && pe < ps)) return { error: t("billErrPeriod") };
  return { data: { name, category, everyMonths: every, amount, nextDue, remindDays, propertyId: propertyId ?? null, note: optStr(fd, "note")?.slice(0, 300) ?? null, periodStart: ps ?? null, periodEnd: pe ?? null } };
}

/**
 * Write down the bill received for a billing period (so it counts in the months of that period, paid or not). One per bill and period: the same period saved
 * again only updates the amount while it is unpaid. Needs both dates and an amount.
 */
async function ensureInvoice(o: { ownerId: string; billId: string; start: Date | null; end: Date | null; amount: number; docId?: string | null }) {
  if (!o.start || !o.end || o.amount <= 0) return null;
  const key = { billId: o.billId, periodStart: o.start, periodEnd: o.end };
  const found = await db.billInvoice.findUnique({ where: { billId_periodStart_periodEnd: key } });
  if (found) {
    if (found.expenseId) return found;
    return db.billInvoice.update({ where: { id: found.id }, data: { amount: o.amount, ...(o.docId ? { docId: o.docId } : {}) } });
  }
  return db.billInvoice.create({ data: { ownerId: o.ownerId, ...key, amount: o.amount, docId: o.docId ?? null } });
}

/** Add a bill (id null) or change one. */
export async function saveBill(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const { owner } = await requireCapActor(CAP);
  const { t } = await getT();
  const f = await billFields(owner.id, fd, t);
  if ("error" in f) return { error: f.error };
  const data = f.data;
  let billId = id;
  if (id) {
    const b = await ownedBill(owner.id, id);
    if (!b) return { error: t("billErrNotFound") };
    await db.bill.update({ where: { id }, data: { ...data, status: b.status === "DONE" ? "ACTIVE" : b.status } });
  } else {
    billId = (await db.bill.create({ data: { ownerId: owner.id, ...data }, select: { id: true } })).id;
  }
  // A bill typed in with its billing period counts in that period too.
  await ensureInvoice({ ownerId: owner.id, billId: billId!, start: data.periodStart, end: data.periodEnd, amount: data.amount });
  revalidatePath("/", "layout");
  return { ok: t("billSaved"), at: Date.now() };
}

/**
 * The bill was paid. It becomes an ordinary expense (so the cash book, the bank check and every report see it), the months it covers are
 * written on it, and the bill moves to its next due date (a one-time bill is finished).
 */
export async function payBill(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireCapActor(CAP);
  const { t, lang } = await getT();
  const bill = await ownedBill(owner.id, id);
  if (!bill || bill.status === "DONE") return { error: t("billErrNotFound") };
  const amount = int(fd, "amount");
  if (!amount || amount <= 0 || amount > 10_000_000) return { error: t("errAmount") };
  const paidOn = parseDateInput(str(fd, "paidOn")) ?? today();
  const paidBy = str(fd, "paidBy") === "OTHER" ? "OTHER" : "CASH";
  // If a bill for a billing period is waiting to be paid, this payment is for it: it counts in that period.
  const invoice = await db.billInvoice.findFirst({ where: { billId: bill.id, expenseId: null }, orderBy: { periodStart: "asc" }, select: { id: true, periodStart: true, periodEnd: true } });
  const next = await recordBillPayment({ ownerId: owner.id, staff, bill, amount, paidOn, paidBy, t, invoice });
  revalidatePath("/", "layout");
  return { ok: next ? t("billPaidOk", { date: fmtDate(next, lang) }) : t("billPaidOnce"), at: Date.now() };
}

type Bill = NonNullable<Awaited<ReturnType<typeof ownedBill>>>;

/** One payment of a bill: the expense, the months it covers (the bill's own cycle, or the period printed on the bill), and the bill's next due date. Returns that date (null for a one time bill). */
async function recordBillPayment(o: { ownerId: string; staff: { id: string; name: string } | null; bill: Bill; amount: number; paidOn: Date; paidBy: "CASH" | "OTHER"; t: Awaited<ReturnType<typeof getT>>["t"]; invoice?: { id: string; periodStart: Date; periodEnd: Date } | null }): Promise<Date | null> {
  const { bill, amount, paidOn, paidBy, staff, t } = o;
  const cycle = afterPayment(bill.nextDue, bill.everyMonths);
  // A bill with a printed billing period counts in that period; otherwise in the months of the bill's own cycle.
  const inv = o.invoice ?? null;
  const coverFrom = inv ? inv.periodStart : cycle.coverFrom;
  const coverTo = inv ? addDays(inv.periodEnd, 1) : cycle.coverTo;
  const covers = !!inv || bill.everyMonths > 0;
  const next = cycle.next;
  await db.$transaction(async (tx) => {
    // Claim it first: the same bill paid twice at once (a double tap) becomes one expense.
    const claimed = await tx.bill.updateMany({
      where: { id: bill.id, nextDue: bill.nextDue, status: bill.status },
      data: { amount, lastPaidOn: paidOn, ...(next ? { nextDue: next } : { status: "DONE" }) },
    });
    if (!claimed.count) throw new Error("already paid");
    const expense = await tx.expense.create({
      data: {
        ownerId: o.ownerId,
        propertyId: bill.propertyId,
        category: bill.category,
        amount,
        spentOn: paidOn,
        vendor: bill.name.slice(0, 120),
        note: t("billExpenseNote", { name: bill.name }).slice(0, 500),
        paidBy,
        source: "MANUAL",
        addedByName: staff?.name ?? null,
        addedByStaffId: staff?.id ?? null,
        billId: bill.id,
        coverFrom: covers ? coverFrom : null,
        coverTo: covers ? coverTo : null,
      },
    });
    if (inv) await tx.billInvoice.update({ where: { id: inv.id }, data: { expenseId: expense.id } });
    // The bill picture received since the last payment goes with this expense, so it shows in the expense list too (pictures only; a PDF stays with the bill).
    const doc = await tx.billDoc.findFirst({
      where: { billId: bill.id, mime: { startsWith: "image/" }, ...(bill.lastPaidOn ? { createdAt: { gt: bill.lastPaidOn } } : {}) },
      orderBy: { createdAt: "desc" },
      select: { mime: true, data: true, sha256: true, phash: true },
    });
    if (doc) await tx.expenseReceipt.create({ data: { expenseId: expense.id, mime: doc.mime, data: doc.data, sha256: doc.sha256, phash: doc.phash } });
  }).catch((e: Error) => {
    if (e.message === "already paid") return null;
    throw e;
  });
  if (staff) await tellExpense(o.ownerId, staff.name, amount, bill.name, paidBy);
  return next;
}

/** Stop reminding about a bill for now (it can be switched on again). */
export async function setBillPaused(id: string, paused: boolean): Promise<void> {
  const { owner } = await requireCapActor(CAP);
  await db.bill.updateMany({ where: { id, ownerId: owner.id, status: paused ? "ACTIVE" : "PAUSED" }, data: { status: paused ? "PAUSED" : "ACTIVE" } });
  revalidatePath("/", "layout");
}

/** Remove a bill. Expenses it already made stay (they just no longer point at it). */
export async function deleteBill(id: string, _: FormState): Promise<FormState> {
  const { owner } = await requireCapActor(CAP);
  const { t } = await getT();
  const r = await db.bill.deleteMany({ where: { id, ownerId: owner.id } });
  if (!r.count) return { error: t("billErrNotFound") };
  revalidatePath("/", "layout");
  return { ok: t("deletedOk"), at: Date.now() };
}


const MAX_DOC_BYTES = 4_000_000;
const isPdf = (b: Buffer) => b.subarray(0, 5).toString("latin1") === "%PDF-";

export type BillScan = {
  error?: string;
  docId?: string;
  read?: BillRead;
  /** The date to start the form with, and whether it was a guess. */
  due?: string;
  dueGuessed?: boolean;
  /** A bill already on the list that this looks like. */
  match?: { id: string; name: string; propertyId: string | null; remindDays: number; note: string | null } | null;
  /** The same picture was already saved with this bill. */
  duplicate?: { name: string } | null;
};

/**
 * The owner has picked a bill, invoice or renewal notice (a photo, a screenshot or a PDF). It is read at once and kept (not yet attached to a bill) so
 * the form can open already filled in. Nothing is added to the bills list until the person saves the form.
 */
export async function readBillPhoto(fd: FormData): Promise<BillScan> {
  const { owner } = await requireCapActor(CAP);
  const { t } = await getT();
  if (!scanEnabled()) return { error: t("wtOff") };
  if (tooManyKey(`bill-scan:${owner.id}`, 30, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
  const file = fd.get("doc");
  if (!(file instanceof File) || file.size === 0) return { error: t("pxPick") };
  if (file.size > MAX_DOC_BYTES) return { error: t("pxBig") };
  const buf = Buffer.from(await file.arrayBuffer());

  let stored: { data: Buffer; mime: string; sha256: string; phash: string | null };
  let forReading: { base64: string; mime: string };
  if (isPdf(buf)) {
    const { createHash } = await import("node:crypto");
    stored = { data: buf, mime: "application/pdf", sha256: createHash("sha256").update(buf).digest("hex"), phash: null };
    forReading = { base64: buf.toString("base64"), mime: "application/pdf" };
  } else {
    const img = await normalizeBill(buf);
    if (!img) return { error: t("billDocUnreadable") };
    stored = img;
    // The copy that is read is larger and sharper than the one that is kept, so small print on a dense invoice can still be read.
    let big = img.data;
    try {
      const sharp = (await import("sharp")).default;
      big = await sharp(buf).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    } catch {
      /* the kept copy is used */
    }
    forReading = { base64: big.toString("base64"), mime: "image/jpeg" };
  }

  const asOf = today();
  let read: BillRead;
  try {
    read = await readBillDocument(forReading.base64, forReading.mime, asOf);
  } catch (e) {
    return { error: e instanceof ScanError && e.code === "unavailable" ? t("wtOff") : t("wtFailed") };
  }
  if (!read.isBill) return { error: t("billDocNotBill") };

  const [bills, same] = await Promise.all([
    db.bill.findMany({ where: { ownerId: owner.id, status: { not: "DONE" } }, select: { id: true, name: true, category: true, everyMonths: true, propertyId: true, remindDays: true, note: true } }),
    db.billDoc.findFirst({ where: { ownerId: owner.id, sha256: stored.sha256, billId: { not: null } }, select: { bill: { select: { name: true } } } }),
    // Pictures that were read but never saved with a bill are tidied away after two days.
    db.billDoc.deleteMany({ where: { ownerId: owner.id, billId: null, createdAt: { lt: new Date(Date.now() - 2 * 86_400_000) } } }),
  ]);
  const doc = await db.billDoc.create({
    data: { ownerId: owner.id, name: file.name.slice(0, 120) || null, mime: stored.mime, data: Uint8Array.from(stored.data), sha256: stored.sha256, phash: stored.phash, read: JSON.parse(JSON.stringify(read)) },
    select: { id: true },
  });
  const due = firstDue(read, asOf);
  const m = matchBill(read, bills);
  return { docId: doc.id, read, due: due.date, dueGuessed: due.guessed, match: m ? { id: m.id, name: m.name, propertyId: m.propertyId, remindDays: m.remindDays, note: m.note } : null, duplicate: same?.bill ? { name: same.bill.name } : null };
}

/**
 * Save the form that opened filled in from a bill picture: a new bill, or (when the person chose it) the bill it matched, with the picture kept on it.
 * If the document was already paid, the payment is recorded too, for the period printed on it.
 */
export async function saveBillFromDoc(docId: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireCapActor(CAP);
  const { t, lang } = await getT();
  const doc = await db.billDoc.findFirst({ where: { id: docId, ownerId: owner.id, billId: null }, select: { id: true } });
  if (!doc) return { error: t("billDocGone") };
  const f = await billFields(owner.id, fd, t);
  if ("error" in f) return { error: f.error };

  const matchId = str(fd, "matchId");
  let bill: Bill | null;
  if (matchId) {
    const b = await ownedBill(owner.id, matchId);
    if (!b) return { error: t("billErrNotFound") };
    bill = await db.bill.update({ where: { id: b.id }, data: { ...f.data, status: b.status === "DONE" ? "ACTIVE" : b.status } });
  } else {
    bill = await db.bill.create({ data: { ownerId: owner.id, ...f.data } });
  }
  await db.billDoc.update({ where: { id: doc.id }, data: { billId: bill.id } });

  // The bill received for its billing period is written down, so it counts in the months it is for (paid or not).
  const invoice = await ensureInvoice({ ownerId: owner.id, billId: bill.id, start: f.data.periodStart, end: f.data.periodEnd, amount: f.data.amount, docId: doc.id });
  let message = t("billSaved");
  if (str(fd, "paid") === "1") {
    const paidOn = parseDateInput(str(fd, "paidOn")) ?? today();
    const amount = f.data.amount;
    if (amount > 0) {
      const next = await recordBillPayment({ ownerId: owner.id, staff, bill, amount, paidOn: paidOn > today() ? today() : paidOn, paidBy: str(fd, "paidBy") === "CASH" ? "CASH" : "OTHER", t, invoice: invoice && !invoice.expenseId ? invoice : null });
      message = next ? t("billPaidOk", { date: fmtDate(next, lang) }) : t("billPaidOnce");
    }
  }
  revalidatePath("/", "layout");
  return { ok: message, at: Date.now() };
}
