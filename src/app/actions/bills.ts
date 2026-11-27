"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCapActor } from "@/lib/auth";
import { parseDateInput, today } from "@/lib/dates";
import { int, optStr, str } from "@/lib/forms";
import { EXPENSE_CATEGORIES, fmtDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { afterPayment, isBillEvery } from "@/lib/bills";
import { tellExpense } from "@/lib/money-alerts";
import type { FormState } from "@/components/action-form";

// Everyone who may fix or delete expenses may look after the bills (owner, manager, accountant, co-owner).
const CAP = "expenses.manage" as const;

async function ownedBill(ownerId: string, id: string) {
  return db.bill.findFirst({ where: { id, ownerId } });
}

/** Add a bill (id null) or change one. */
export async function saveBill(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  const { owner } = await requireCapActor(CAP);
  const { t } = await getT();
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
  if (propertyId && !(await db.property.findFirst({ where: { id: propertyId, ownerId: owner.id }, select: { id: true } }))) return { error: t("errPropertyNotFound") };
  const data = { name, category, everyMonths: every, amount, nextDue, remindDays, propertyId: propertyId ?? null, note: optStr(fd, "note")?.slice(0, 300) ?? null };
  if (id) {
    const b = await ownedBill(owner.id, id);
    if (!b) return { error: t("billErrNotFound") };
    await db.bill.update({ where: { id }, data: { ...data, status: b.status === "DONE" ? "ACTIVE" : b.status } });
  } else {
    await db.bill.create({ data: { ownerId: owner.id, ...data } });
  }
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
  const { coverFrom, coverTo, next } = afterPayment(bill.nextDue, bill.everyMonths);
  await db.$transaction(async (tx) => {
    // Claim it first: the same bill paid twice at once (a double tap) becomes one expense.
    const claimed = await tx.bill.updateMany({
      where: { id: bill.id, nextDue: bill.nextDue, status: bill.status },
      data: { amount, lastPaidOn: paidOn, ...(next ? { nextDue: next } : { status: "DONE" }) },
    });
    if (!claimed.count) throw new Error("already paid");
    await tx.expense.create({
      data: {
        ownerId: owner.id,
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
        coverFrom: bill.everyMonths > 0 ? coverFrom : null,
        coverTo: bill.everyMonths > 0 ? coverTo : null,
      },
    });
  }).catch((e: Error) => {
    if (e.message === "already paid") return null;
    throw e;
  });
  if (staff) await tellExpense(owner.id, staff.name, amount, bill.name, paidBy);
  revalidatePath("/", "layout");
  return { ok: next ? t("billPaidOk", { date: fmtDate(next, lang) }) : t("billPaidOnce"), at: Date.now() };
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

