import "server-only";
import { db } from "./db";
import { addDays, monthRange, periodKey } from "./dates";
import { canonicalCategory } from "./format";
import { ageDays, bedDays, costPerHead, expectedCash, FOOD_CATEGORIES, isCashRefund, perDay, vacancyCost } from "./money-calc";

/**
 * The single source of every money number in Neravu. A tile on the dashboard and the page behind it
 * both read from here, so the rows on that page always add up to the tile.
 */

const LIVE = ["ACTIVE", "NOTICE"];

// ---------- Cash in hand ----------

export type CashLine = { id: string; dir: "in" | "out"; date: Date; kind: "RENT" | "EXPENSE" | "REFUND"; label: string; sub: string | null; amount: number; href: string };
export type CashPosition = { openingDay: Date | null; opening: number; lines: CashLine[]; cashIn: number; cashOut: number; expected: number };

/**
 * What should be in the cash drawer at the end of `upTo`. It starts from the last day the owner counted
 * the cash (before `baselineBefore`), or from the 1st of the month when nothing was ever counted, then adds cash
 * received and takes off cash expenses and cash refunds.
 */
export async function cashPosition(ownerId: string, upTo: Date, baselineBefore: Date = addDays(upTo, 1)): Promise<CashPosition> {
  const base = await db.dayClose.findFirst({ where: { ownerId, cashCounted: { not: null }, day: { lt: baselineBefore } }, orderBy: { day: "desc" } });
  const from = base ? addDays(base.day, 1) : new Date(Date.UTC(upTo.getUTCFullYear(), upTo.getUTCMonth(), 1));
  const to = addDays(upTo, 1);
  const [ins, refunds, spends] = await Promise.all([
    db.payment.findMany({
      where: { tenant: { ownerId }, method: "CASH", amount: { gt: 0 }, paidOn: { gte: from, lt: to } },
      include: { tenant: { select: { name: true } } },
    }),
    db.payment.findMany({ where: { tenant: { ownerId }, method: "REFUND", paidOn: { gte: from, lt: to } }, include: { tenant: { select: { name: true } } } }),
    db.expense.findMany({ where: { ownerId, paidBy: "CASH", spentOn: { gte: from, lt: to } } }),
  ]);
  const lines: CashLine[] = [
    ...ins.map((p): CashLine => ({ id: `p${p.id}`, dir: "in", date: p.paidOn, kind: "RENT", label: p.tenant.name, sub: p.recordedByName, amount: p.amount, href: `/tenants/${p.tenantId}` })),
    ...refunds.filter(isCashRefund).map((p): CashLine => ({ id: `r${p.id}`, dir: "out", date: p.paidOn, kind: "REFUND", label: p.tenant.name, sub: null, amount: -p.amount, href: `/tenants/${p.tenantId}` })),
    ...spends.map((e): CashLine => ({ id: `e${e.id}`, dir: "out", date: e.spentOn, kind: "EXPENSE", label: canonicalCategory(e.category), sub: e.vendor ?? e.addedByName, amount: e.amount, href: `/expenses/${e.id}` })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.id.localeCompare(b.id));
  const opening = base?.cashCounted ?? 0;
  const cashIn = lines.filter((l) => l.dir === "in").reduce((s, l) => s + l.amount, 0);
  const cashOut = lines.filter((l) => l.dir === "out").reduce((s, l) => s + l.amount, 0);
  return { openingDay: base?.day ?? null, opening, lines, cashIn, cashOut, expected: expectedCash(opening, cashIn, cashOut) };
}

// ---------- Cash held by caretakers ----------

export type HeldRow = { id: number; tenant: string; paidOn: Date; amount: number; days: number };
export type HeldBy = { staffId: string; name: string; amount: number; oldestDays: number; rows: HeldRow[] };

/** Cash payments a caretaker took that the owner has not yet confirmed receiving, with how old each is. */
export async function caretakerCash(ownerId: string, asOf: Date): Promise<HeldBy[]> {
  const pays = await db.payment.findMany({
    where: { method: "CASH", amount: { gt: 0 }, handedOverAt: null, recordedByStaffId: { not: null }, tenant: { ownerId } },
    include: { tenant: { select: { name: true } } },
    orderBy: { paidOn: "asc" },
  });
  if (!pays.length) return [];
  const staff = await db.staff.findMany({ where: { ownerId, id: { in: [...new Set(pays.map((p) => p.recordedByStaffId!))] } }, select: { id: true, name: true } });
  const names = new Map(staff.map((s) => [s.id, s.name]));
  const by = new Map<string, HeldBy>();
  for (const p of pays) {
    const name = names.get(p.recordedByStaffId!);
    if (!name) continue;
    const g = by.get(p.recordedByStaffId!) ?? { staffId: p.recordedByStaffId!, name, amount: 0, oldestDays: 0, rows: [] };
    const days = ageDays(p.paidOn, asOf);
    g.rows.push({ id: p.id, tenant: p.tenant.name, paidOn: p.paidOn, amount: p.amount, days });
    g.amount += p.amount;
    g.oldestDays = Math.max(g.oldestDays, days);
    by.set(p.recordedByStaffId!, g);
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount);
}

// ---------- Beds: occupancy and the cost of empty ones ----------

export type BedRow = { id: string; room: string; label: string; rent: number; tenant: { id: string; name: string } | null };
export type PropertyBeds = { id: string; name: string; beds: BedRow[]; occupied: number };
export type BedsView = { properties: PropertyBeds[]; total: number; occupied: number; vacant: number; vacantRent: number; vacantPerDay: number; occupancy: number };

export async function bedsView(ownerId: string): Promise<BedsView> {
  const props = await db.property.findMany({
    where: { ownerId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      rooms: {
        orderBy: { number: "asc" },
        select: { number: true, rent: true, beds: { orderBy: { label: "asc" }, select: { id: true, label: true, tenants: { where: { status: { in: LIVE } }, select: { id: true, name: true }, take: 1 } } } },
      },
    },
  });
  const properties = props.map((p): PropertyBeds => {
    const beds = p.rooms.flatMap((r) => r.beds.map((b): BedRow => ({ id: b.id, room: r.number, label: b.label, rent: r.rent, tenant: b.tenants[0] ?? null })));
    return { id: p.id, name: p.name, beds, occupied: beds.filter((b) => b.tenant).length };
  });
  const all = properties.flatMap((p) => p.beds);
  const occupied = all.filter((b) => b.tenant).length;
  const vacantRent = vacancyCost(all.filter((b) => !b.tenant).map((b) => b.rent));
  return { properties, total: all.length, occupied, vacant: all.length - occupied, vacantRent, vacantPerDay: perDay(vacantRent), occupancy: all.length ? Math.round((occupied / all.length) * 100) : 0 };
}

// ---------- This month: money in, money out, food ----------

export type InRow = { id: number; tenantId: string; tenant: string; paidOn: Date; method: string; amount: number; by: string | null };
export type OutRow = { id: string; category: string; spentOn: Date; vendor: string | null; note: string | null; paidBy: string; amount: number; by: string | null };

export async function monthMoney(ownerId: string, asOf: Date) {
  const range = monthRange(periodKey(asOf))!;
  const [pays, spends] = await Promise.all([
    db.payment.findMany({
      where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } },
      include: { tenant: { select: { id: true, name: true } } },
      orderBy: [{ paidOn: "desc" }, { id: "desc" }],
    }),
    db.expense.findMany({ where: { ownerId, spentOn: { gte: range.start, lt: range.end } }, orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] }),
  ]);
  const ins = pays.map((p): InRow => ({ id: p.id, tenantId: p.tenant.id, tenant: p.tenant.name, paidOn: p.paidOn, method: p.method, amount: p.amount, by: p.recordedByName }));
  const outs = spends.map((e): OutRow => ({ id: e.id, category: canonicalCategory(e.category), spentOn: e.spentOn, vendor: e.vendor, note: e.note, paidBy: e.paidBy, amount: e.amount, by: e.addedByName }));
  return { range, ins, outs, totalIn: ins.reduce((s, r) => s + r.amount, 0), totalOut: outs.reduce((s, r) => s + r.amount, 0) };
}

export type FoodView = { rows: OutRow[]; total: number; people: { id: string; name: string; days: number }[]; bedDays: number; perHead: number };

/** Food is looked at over the last 30 days, so one big grocery bill early in a month does not distort it. */
export const FOOD_WINDOW_DAYS = 30;

export async function foodView(ownerId: string, asOf: Date): Promise<FoodView> {
  const to = addDays(asOf, 1);
  const from = addDays(asOf, -(FOOD_WINDOW_DAYS - 1));
  const spends = await db.expense.findMany({ where: { ownerId, spentOn: { gte: from, lt: to } }, orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] });
  const rows = spends
    .map((e): OutRow => ({ id: e.id, category: canonicalCategory(e.category), spentOn: e.spentOn, vendor: e.vendor, note: e.note, paidBy: e.paidBy, amount: e.amount, by: e.addedByName }))
    .filter((o) => (FOOD_CATEGORIES as readonly string[]).includes(o.category));
  const tenants = await db.tenant.findMany({
    where: { ownerId, moveInDate: { lt: to } },
    select: { id: true, name: true, moveInDate: true, moveOutDate: true, status: true },
    orderBy: { name: "asc" },
  });
  const people = tenants
    .map((t) => ({ id: t.id, name: t.name, days: bedDays({ moveIn: t.moveInDate, moveOut: t.moveOutDate, status: t.status }, from, to) }))
    .filter((p) => p.days > 0);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const days = people.reduce((s, p) => s + p.days, 0);
  return { rows, total, people, bedDays: days, perHead: costPerHead(total, days) };
}

// ---------- Deposits held ----------

export type DepositRow = { id: string; name: string; where: string; deposit: number; status: string };

export async function depositsView(ownerId: string): Promise<{ rows: DepositRow[]; total: number }> {
  const tenants = await db.tenant.findMany({
    where: { ownerId, status: { in: LIVE }, deposit: { gt: 0 } },
    select: { id: true, name: true, deposit: true, status: true, property: { select: { name: true } }, bed: { select: { label: true, room: { select: { number: true } } } } },
    orderBy: { name: "asc" },
  });
  const rows = tenants.map((t): DepositRow => ({ id: t.id, name: t.name, where: `${t.property.name}${t.bed ? ` · ${t.bed.room.number}${t.bed.label}` : ""}`, deposit: t.deposit, status: t.status }));
  return { rows, total: rows.reduce((s, r) => s + r.deposit, 0) };
}

// ---------- Everything the dashboard tiles show ----------

export async function moneyOverview(ownerId: string, asOf: Date) {
  const range = monthRange(periodKey(asOf))!;
  const [cash, held, beds, food, dep, collectedAgg, spentAgg, expectedAgg, lastClose] = await Promise.all([
    cashPosition(ownerId, asOf),
    caretakerCash(ownerId, asOf),
    bedsView(ownerId),
    foodView(ownerId, asOf),
    depositsView(ownerId),
    db.payment.aggregate({ where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { ownerId, spentOn: { gte: range.start, lt: range.end } }, _sum: { amount: true } }),
    db.tenant.aggregate({ where: { ownerId, status: { in: LIVE } }, _sum: { monthlyRent: true } }),
    db.dayClose.findFirst({ where: { ownerId, cashCounted: { not: null } }, orderBy: { day: "desc" } }),
  ]);
  const collected = collectedAgg._sum.amount ?? 0;
  const spent = spentAgg._sum.amount ?? 0;
  const heldTotal = held.reduce((s, h) => s + h.amount, 0);
  return {
    range,
    collected,
    expected: expectedAgg._sum.monthlyRent ?? 0,
    spent,
    profit: collected - spent,
    cash,
    lastClose,
    held,
    heldTotal,
    oldestHeldDays: held.reduce((m, h) => Math.max(m, h.oldestDays), 0),
    beds,
    food,
    deposits: dep,
  };
}

export type MoneyKind = "dues" | "cash" | "caretaker" | "vacancy" | "profit" | "food" | "deposits" | "collected" | "expenses" | "occupancy";
export const MONEY_KINDS: MoneyKind[] = ["dues", "cash", "caretaker", "vacancy", "profit", "food", "deposits", "collected", "expenses", "occupancy"];
