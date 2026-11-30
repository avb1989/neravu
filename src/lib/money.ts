import "server-only";
import { db } from "./db";
import { addDays, diffDays, monthRange, periodKey, today } from "./dates";
import { canonicalCategory } from "./format";
import { syncRentCharges, tenantBalances } from "./ledger";
import { periodsBetween, revenueMonth } from "./revenue";
import { coverMonths, dueState, invoiceShares, monthShares, monthlyEquivalent, type DueState } from "./bills";
import { depositPortions, ageDays, bedDays, costPerHead, expectedCash, FOOD_CATEGORIES, isCashRefund, perDay, splitByWeight, unpaidByCharge, vacancyCost } from "./money-calc";

/**
 * The single source of every money number in Neravu. A tile on the dashboard and the page behind it
 * both read from here, so the rows on that page always add up to the tile.
 */

const LIVE = ["ACTIVE", "NOTICE"];

/**
 * Which properties a number is about. null means every property (nothing chosen). With a list, only those properties' tenants,
 * rooms and expenses count; an expense that belongs to no property (a general one) is left out, because it cannot be given to one.
 */
export type Scope = string[] | null;
const inProp = (scope: Scope) => (scope ? { propertyId: { in: scope } } : {});

// ---------- Cash in hand ----------

export type CashLine = { id: string; dir: "in" | "out"; date: Date; kind: "RENT" | "EXPENSE" | "REFUND"; label: string; sub: string | null; amount: number; href: string };
export type CashPosition = { openingDay: Date | null; opening: number; lines: CashLine[]; cashIn: number; cashOut: number; expected: number };

/**
 * What should be in the cash drawer at the end of `upTo`. It starts from the last day the owner counted
 * the cash (before `baselineBefore`), or from the 1st of the month when nothing was ever counted, then adds cash
 * received and takes off cash expenses and cash refunds.
 */
export async function cashPosition(ownerId: string, upTo: Date, baselineBefore: Date = addDays(upTo, 1), scope: Scope = null): Promise<CashPosition> {
  // The drawer is counted for the whole business, so a count cannot be the starting point for some properties only.
  const base = scope ? null : await db.dayClose.findFirst({ where: { ownerId, cashCounted: { not: null }, day: { lt: baselineBefore } }, orderBy: { day: "desc" } });
  const from = base ? addDays(base.day, 1) : new Date(Date.UTC(upTo.getUTCFullYear(), upTo.getUTCMonth(), 1));
  const to = addDays(upTo, 1);
  const [ins, refunds, spends] = await Promise.all([
    db.payment.findMany({
      where: { tenant: { ownerId, ...inProp(scope) }, method: "CASH", amount: { gt: 0 }, paidOn: { gte: from, lt: to } },
      include: { tenant: { select: { name: true } } },
    }),
    db.payment.findMany({ where: { tenant: { ownerId, ...inProp(scope) }, method: "REFUND", paidOn: { gte: from, lt: to } }, include: { tenant: { select: { name: true } } } }),
    db.expense.findMany({ where: { ownerId, ...inProp(scope), paidBy: "CASH", spentOn: { gte: from, lt: to } } }),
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

export type HeldRow = { id: number; tenantId: string; tenant: string; paidOn: Date; amount: number; days: number };
export type HeldBy = { staffId: string; name: string; amount: number; oldestDays: number; rows: HeldRow[] };

/** Cash payments a caretaker took that the owner has not yet confirmed receiving, with how old each is. */
export async function caretakerCash(ownerId: string, asOf: Date, scope: Scope = null): Promise<HeldBy[]> {
  const pays = await db.payment.findMany({
    where: { method: "CASH", amount: { gt: 0 }, handedOverAt: null, recordedByStaffId: { not: null }, tenant: { ownerId, ...inProp(scope) } },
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
    g.rows.push({ id: p.id, tenantId: p.tenantId, tenant: p.tenant.name, paidOn: p.paidOn, amount: p.amount, days });
    g.amount += p.amount;
    g.oldestDays = Math.max(g.oldestDays, days);
    by.set(p.recordedByStaffId!, g);
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount);
}

// ---------- Beds: occupancy and the cost of empty ones ----------

export type BedRow = { id: string; room: string; label: string; rent: number; tenant: { id: string; name: string } | null; vacantSince: Date | null; vacantDays: number };
export type PropertyBeds = { id: string; name: string; beds: BedRow[]; occupied: number };
export type BedsView = { avgVacantDays: number; properties: PropertyBeds[]; total: number; occupied: number; vacant: number; vacantRent: number; vacantPerDay: number; occupancy: number };

export async function bedsView(ownerId: string, asOf: Date = today(), scope: Scope = null): Promise<BedsView> {
  const props = await db.property.findMany({
    where: { ownerId, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      createdAt: true,
      rooms: {
        orderBy: { number: "asc" },
        select: { number: true, rent: true, beds: { orderBy: { label: "asc" }, select: { id: true, label: true, tenants: { select: { id: true, name: true, status: true, moveOutDate: true } } } } },
      },
    },
  });
  const properties = props.map((p): PropertyBeds => {
    const beds = p.rooms.flatMap((r) => r.beds.map((b): BedRow => {
      const live = b.tenants.find((x) => LIVE.includes(x.status)) ?? null;
      // Vacant since the last tenant left; a bed nobody ever used counts from the day the PG was added.
      const left = b.tenants.filter((x) => x.status === "MOVED_OUT" && x.moveOutDate).map((x) => x.moveOutDate!.getTime());
      const since = live ? null : left.length ? new Date(Math.max(...left)) : p.createdAt;
      return { id: b.id, room: r.number, label: b.label, rent: r.rent, tenant: live ? { id: live.id, name: live.name } : null, vacantSince: since, vacantDays: since ? Math.max(0, diffDays(asOf, since)) : 0 };
    }));
    return { id: p.id, name: p.name, beds, occupied: beds.filter((b) => b.tenant).length };
  });
  const all = properties.flatMap((p) => p.beds);
  const occupied = all.filter((b) => b.tenant).length;
  const vacantRent = vacancyCost(all.filter((b) => !b.tenant).map((b) => b.rent));
  const empties = all.filter((b) => !b.tenant);
  return { avgVacantDays: empties.length ? Math.round(empties.reduce((n, b) => n + b.vacantDays, 0) / empties.length) : 0, properties, total: all.length, occupied, vacant: all.length - occupied, vacantRent, vacantPerDay: perDay(vacantRent), occupancy: all.length ? Math.round((occupied / all.length) * 100) : 0 };
}

// ---------- Revenue: rent and charges by the month they are for ----------

/** One charge counted in the month it is for. */
export type RevenueRow = { monthStart: Date; propertyId: string | null; bedId: string | null; amount: number };

/**
 * What each month in [from, to) earned, row by row: rent counts in the month it is for (its billing month), other charges in the month they fall due,
 * whether or not the tenant has paid yet. Deposits are never revenue (they are the tenant's money to give back). A waived charge is 0, so it counts for nothing.
 * `from` and `to` are the first days of months.
 */
export async function revenueRows(ownerId: string, from: Date, to: Date, scope: Scope = null): Promise<RevenueRow[]> {
  const periods = periodsBetween(from, to);
  const charges = await db.charge.findMany({
    where: {
      tenant: { ownerId, ...inProp(scope) },
      type: { not: "DEPOSIT" },
      amount: { not: 0 },
      OR: [{ type: "RENT", period: { in: periods } }, { OR: [{ type: { not: "RENT" } }, { period: null }], dueDate: { gte: from, lt: to } }],
    },
    select: { amount: true, type: true, period: true, dueDate: true, tenant: { select: { propertyId: true, bedId: true } } },
  });
  return charges
    .map((c) => ({ monthStart: revenueMonth(c), propertyId: c.tenant.propertyId, bedId: c.tenant.bedId, amount: c.amount }))
    .filter((r) => r.monthStart >= from && r.monthStart < to);
}

// ---------- Earnings: money collected without deposits ----------

/** Deposit part of every payment made in [from, to): payment id -> rupees that were deposit. */
export async function depositParts(ownerId: string, from: Date, to: Date, scope: Scope = null): Promise<Map<number, number>> {
  const tenants = await db.tenant.findMany({
    where: { ownerId, ...inProp(scope), payments: { some: { paidOn: { gte: from, lt: to }, amount: { gt: 0 } } } },
    select: { charges: { select: { type: true, amount: true, dueDate: true } }, payments: { select: { id: true, amount: true, paidOn: true } } },
  });
  const out = new Map<number, number>();
  for (const t of tenants) {
    // The split needs the tenant's whole history (oldest charge first); only this period's payments are kept.
    const inRange = new Set(t.payments.filter((p) => p.paidOn >= from && p.paidOn < to).map((p) => p.id));
    for (const [id, dep] of depositPortions(t.charges, t.payments)) if (inRange.has(id)) out.set(id, dep);
  }
  return out;
}

/** Money collected in a period: gross, the deposit part (to be returned), and what is left (earnings). */
export async function earnedIn(ownerId: string, from: Date, to: Date) {
  const [agg, parts] = await Promise.all([
    db.payment.aggregate({ where: { tenant: { ownerId }, paidOn: { gte: from, lt: to }, amount: { gt: 0 } }, _sum: { amount: true } }),
    depositParts(ownerId, from, to),
  ]);
  const gross = agg._sum.amount ?? 0;
  const deposit = [...parts.entries()].reduce((s, [, v]) => s + v, 0);
  return { gross, deposit, earned: gross - deposit };
}

// ---------- This month: money in, money out, food ----------

/** `amount` is what was paid; `dep` is the part of it that was security deposit (not earnings). */
export type InRow = { id: number; tenantId: string; tenant: string; paidOn: Date; method: string; amount: number; dep: number; by: string | null };
export type OutRow = { id: string; category: string; spentOn: Date; vendor: string | null; note: string | null; paidBy: string; amount: number; by: string | null };

export async function monthMoney(ownerId: string, asOf: Date, scope: Scope = null) {
  const range = monthRange(periodKey(asOf))!;
  const [parts, pays, spends] = await Promise.all([
    depositParts(ownerId, range.start, range.end, scope),
    db.payment.findMany({
      where: { tenant: { ownerId, ...inProp(scope) }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } },
      include: { tenant: { select: { id: true, name: true } } },
      orderBy: [{ paidOn: "desc" }, { id: "desc" }],
    }),
    db.expense.findMany({ where: { ownerId, ...inProp(scope), spentOn: { gte: range.start, lt: range.end } }, orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] }),
  ]);
  const ins = pays.map((p): InRow => ({ id: p.id, tenantId: p.tenant.id, tenant: p.tenant.name, paidOn: p.paidOn, method: p.method, amount: p.amount, dep: parts.get(p.id) ?? 0, by: p.recordedByName }));
  const outs = spends.map((e): OutRow => ({ id: e.id, category: canonicalCategory(e.category), spentOn: e.spentOn, vendor: e.vendor, note: e.note, paidBy: e.paidBy, amount: e.amount, by: e.addedByName }));
  return { range, ins, outs, totalIn: ins.reduce((s, r) => s + r.amount - r.dep, 0), totalDeposit: ins.reduce((s, r) => s + r.dep, 0), totalOut: outs.reduce((s, r) => s + r.amount, 0) };
}

export type FoodView = { rows: OutRow[]; total: number; people: { id: string; name: string; days: number }[]; bedDays: number; perHead: number };

/** Food is looked at over the last 30 days, so one big grocery bill early in a month does not distort it. */
export const FOOD_WINDOW_DAYS = 30;

export async function foodView(ownerId: string, asOf: Date, scope: Scope = null): Promise<FoodView> {
  const to = addDays(asOf, 1);
  const from = addDays(asOf, -(FOOD_WINDOW_DAYS - 1));
  const spends = await db.expense.findMany({ where: { ownerId, ...inProp(scope), spentOn: { gte: from, lt: to } }, orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] });
  const rows = spends
    .map((e): OutRow => ({ id: e.id, category: canonicalCategory(e.category), spentOn: e.spentOn, vendor: e.vendor, note: e.note, paidBy: e.paidBy, amount: e.amount, by: e.addedByName }))
    .filter((o) => (FOOD_CATEGORIES as readonly string[]).includes(o.category));
  const tenants = await db.tenant.findMany({
    where: { ownerId, ...inProp(scope), moveInDate: { lt: to } },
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

export async function depositsView(ownerId: string, scope: Scope = null): Promise<{ rows: DepositRow[]; total: number }> {
  const tenants = await db.tenant.findMany({
    where: { ownerId, ...inProp(scope), status: { in: LIVE }, deposit: { gt: 0 } },
    select: { id: true, name: true, deposit: true, status: true, property: { select: { name: true } }, bed: { select: { label: true, room: { select: { number: true } } } } },
    orderBy: { name: "asc" },
  });
  const rows = tenants.map((t): DepositRow => ({ id: t.id, name: t.name, where: `${t.property.name}${t.bed ? ` · ${t.bed.room.number}${t.bed.label}` : ""}`, deposit: t.deposit, status: t.status }));
  return { rows, total: rows.reduce((s, r) => s + r.deposit, 0) };
}

// ---------- Revenue leakage ----------

export type LeakKind = "RENT" | "DEPOSIT" | "OTHER";
export type LeakRow = { key: string; left: boolean; tenantId: string; name: string; where: string; kind: LeakKind; label: string; since: Date; amount: number };
export type DiscountRow = { tenantId: string; name: string; where: string; roomRent: number; agreed: number; amount: number };

/**
 * Where money is slipping away, with every rupee tied to a tenant and a charge: rent not paid, deposit not
 * collected, other charges not paid (they add up to the dues), and rent agreed below the room's rate.
 */
export async function leakageView(ownerId: string, asOf: Date, scope: Scope = null) {
  const tenants = await db.tenant.findMany({
    where: { ownerId, ...inProp(scope) },
    select: {
      id: true,
      name: true,
      status: true,
      monthlyRent: true,
      property: { select: { name: true } },
      bed: { select: { label: true, room: { select: { number: true, rent: true } } } },
      charges: { where: { dueDate: { lte: asOf } }, select: { id: true, type: true, description: true, amount: true, dueDate: true } },
      payments: { select: { amount: true } },
    },
    orderBy: { name: "asc" },
  });
  const rows: LeakRow[] = [];
  const discounts: DiscountRow[] = [];
  for (const t of tenants) {
    const where = `${t.property.name}${t.bed ? ` · ${t.bed.room.number}${t.bed.label}` : ""}`;
    const paid = t.payments.reduce((s, p) => s + Math.max(0, p.amount), 0);
    for (const u of unpaidByCharge(t.charges, paid)) {
      const kind: LeakKind = u.charge.type === "RENT" ? "RENT" : u.charge.type === "DEPOSIT" ? "DEPOSIT" : "OTHER";
      rows.push({ key: u.charge.id, left: t.status === "MOVED_OUT", tenantId: t.id, name: t.name, where, kind, label: u.charge.description, since: u.charge.dueDate, amount: u.unpaid });
    }
    if (t.status !== "MOVED_OUT" && t.bed && t.bed.room.rent > t.monthlyRent) {
      discounts.push({ tenantId: t.id, name: t.name, where, roomRent: t.bed.room.rent, agreed: t.monthlyRent, amount: t.bed.room.rent - t.monthlyRent });
    }
  }
  const sum = (k: LeakKind) => rows.filter((r) => r.kind === k).reduce((s, r) => s + r.amount, 0);
  const rent = sum("RENT"), deposit = sum("DEPOSIT"), other = sum("OTHER");
  return { rows, discounts, rent, deposit, other, left: rows.filter((r) => r.left).reduce((s, r) => s + r.amount, 0), leftCount: new Set(rows.filter((r) => r.left).map((r) => r.tenantId)).size, total: rent + deposit + other, discountTotal: discounts.reduce((s, d) => s + d.amount, 0) };
}

// ---------- Which property (and room) makes money ----------

export type RoomProfit = { id: string; number: string; beds: number; occupied: number; collected: number; revenue: number; cost: number; profit: number };
export type PropertyProfit = { id: string; name: string; beds: number; occupied: number; collected: number; otherCollected: number; revenue: number; otherRevenue: number; own: number; shared: number; cost: number; profit: number; rooms: RoomProfit[] };

/**
 * This month, per property and room: money collected from the people in it, and the costs it carries (its own
 * expenses plus a share of shared ones, split by beds; a property's cost is split over its rooms by occupied beds).
 */
export async function profitView(ownerId: string, asOf: Date, scope: Scope = null): Promise<{ properties: PropertyProfit[]; collected: number; revenue: number; cost: number; profit: number }> {
  const range = monthRange(periodKey(asOf))!;
  const [parts, props, pays, spends, revenue] = await Promise.all([
    depositParts(ownerId, range.start, range.end, scope),
    db.property.findMany({
      where: { ownerId, ...(scope ? { id: { in: scope } } : {}) },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, rooms: { orderBy: { number: "asc" }, select: { id: true, number: true, beds: { select: { id: true, tenants: { where: { status: { in: LIVE } }, select: { id: true }, take: 1 } } } } } },
    }),
    db.payment.findMany({ where: { tenant: { ownerId, ...inProp(scope) }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, select: { id: true, amount: true, tenant: { select: { propertyId: true, bedId: true } } } }),
    // What this month really costs (a big bill counts a share in each month it covers), so the profit of a property is the same in every report.
    monthlyCostRows(ownerId, range.start, range.end, scope),
    // What the month earned: rent counts in the month it is for, paid or not.
    revenueRows(ownerId, range.start, range.end, scope),
  ]);
  // Deposits are the tenant's money to give back: only rent and other charges count as collected.
  const earned = pays.map((x) => ({ ...x, amount: x.amount - (parts.get(x.id) ?? 0) }));
  const bedRoom = new Map<string, string>();
  for (const p of props) for (const r of p.rooms) for (const b of r.beds) bedRoom.set(b.id, r.id);
  const bedCounts = props.map((p) => p.rooms.reduce((n, r) => n + r.beds.length, 0));
  const sharedTotal = spends.filter((e) => !e.propertyId || !props.some((p) => p.id === e.propertyId)).reduce((s, e) => s + e.amount, 0);
  const sharedParts = splitByWeight(sharedTotal, bedCounts);
  const properties = props.map((p, i): PropertyProfit => {
    const own = spends.filter((e) => e.propertyId === p.id).reduce((s, e) => s + e.amount, 0);
    const cost = own + sharedParts[i];
    const roomsRaw = p.rooms.map((r) => ({ r, occupied: r.beds.filter((b) => b.tenants.length).length }));
    const costParts = splitByWeight(cost, roomsRaw.map((x) => x.occupied));
    const mine = earned.filter((x) => x.tenant.propertyId === p.id);
    const rooms = roomsRaw.map((x, k): RoomProfit => {
      const collected = mine.filter((y) => y.tenant.bedId && bedRoom.get(y.tenant.bedId) === x.r.id).reduce((s, y) => s + y.amount, 0);
      const earnedHere = revenue.filter((y) => y.propertyId === p.id && y.bedId && bedRoom.get(y.bedId) === x.r.id).reduce((s, y) => s + y.amount, 0);
      return { id: x.r.id, number: x.r.number, beds: x.r.beds.length, occupied: x.occupied, collected, revenue: earnedHere, cost: costParts[k], profit: earnedHere - costParts[k] };
    });
    const collected = mine.reduce((s, y) => s + y.amount, 0);
    const earnedRent = revenue.filter((y) => y.propertyId === p.id).reduce((s, y) => s + y.amount, 0);
    // Profit is what the month earned (rent for the month, paid or not) minus what the month cost.
    return { id: p.id, name: p.name, beds: bedCounts[i], occupied: roomsRaw.reduce((n, x) => n + x.occupied, 0), collected, otherCollected: collected - rooms.reduce((s, x) => s + x.collected, 0), revenue: earnedRent, otherRevenue: earnedRent - rooms.reduce((s, x) => s + x.revenue, 0), own, shared: sharedParts[i], cost, profit: earnedRent - cost, rooms };
  });
  const collected = properties.reduce((s, p) => s + p.collected, 0);
  const earnedTotal = properties.reduce((s, p) => s + p.revenue, 0);
  const cost = properties.reduce((s, p) => s + p.cost, 0);
  return { properties, collected, revenue: earnedTotal, cost, profit: earnedTotal - cost };
}

// ---------- The owner's morning briefing ----------

export async function briefingView(ownerId: string, asOf: Date, scope: Scope = null) {
  const balances = await tenantBalances(ownerId, scope ? { propertyIds: scope } : {});
  const [newLeads, moveOuts, complaints] = await Promise.all([
    db.lead.count({ where: { ownerId, ...inProp(scope), status: "NEW" } }),
    db.tenant.findMany({ where: { ownerId, ...inProp(scope), status: "NOTICE", moveOutDate: { lte: asOf } }, select: { id: true, name: true } }),
    db.complaint.findMany({ where: { ownerId, ...inProp(scope), status: { in: ["OPEN", "FIXER_ASSIGNED"] } }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
  ]);
  const overdue = [...balances.values()].filter((b) => b.outstanding > 0 && b.overdueDays > 0);
  const stale = complaints.filter((c) => Date.now() - c.createdAt.getTime() > 48 * 3600_000);
  return { overdue: overdue.length, overdueAmount: overdue.reduce((s, b) => s + b.outstanding, 0), newLeads, moveOuts, complaints: complaints.length, stale };
}

// ---------- Bank credits nobody matched ----------

export type UnmatchedRow = { id: string; payer: string | null; bank: string | null; utr: string | null; at: Date; amount: number };

export async function unmatchedView(ownerId: string): Promise<{ rows: UnmatchedRow[]; total: number }> {
  const rows = await db.bankCredit.findMany({ where: { ownerId, status: "UNMATCHED" }, orderBy: { createdAt: "desc" } });
  const mapped = rows.map((r): UnmatchedRow => ({ id: r.id, payer: r.payer, bank: r.bank, utr: r.utr, at: r.createdAt, amount: Math.round(r.amountPaise / 100) }));
  return { rows: mapped, total: mapped.reduce((s, r) => s + r.amount, 0) };
}

// ---------- Bills and renewals ----------

export type BillRowView = { id: string; name: string; every: number; amount: number; perMonth: number; nextDue: Date; property: string | null; days: number; state: DueState };

/**
 * The bills the PG pays again and again, and what they cost every month: monthly bills as they are, and yearly / 6-monthly / 3-monthly bills
 * spread over their months (a yearly 12,000 is 1,000 a month). Bills with no amount yet are left out and counted separately.
 */
export async function billsView(ownerId: string, asOf: Date, scope: Scope = null) {
  const bills = await db.bill.findMany({
    where: { ownerId, status: "ACTIVE", ...(scope ? { OR: [{ propertyId: null }, { propertyId: { in: scope } }] } : {}) },
    orderBy: [{ nextDue: "asc" }, { name: "asc" }],
    include: { property: { select: { name: true } } },
  });
  const rows = bills.map((b): BillRowView => ({ id: b.id, name: b.name, every: b.everyMonths, amount: b.amount, perMonth: monthlyEquivalent(b.amount, b.everyMonths), nextDue: b.nextDue, property: b.property?.name ?? null, ...(() => { const d = dueState(b.nextDue, asOf); return { days: d.days, state: d.state }; })() }));
  const late = rows.filter((r) => r.state === "OVERDUE");
  const due30 = rows.filter((r) => r.state === "TODAY" || r.state === "SOON");
  const total = (xs: BillRowView[]) => xs.reduce((s, r) => s + r.amount, 0);
  const recurring = rows.filter((r) => r.every > 0);
  const monthly = recurring.filter((r) => r.every === 1).reduce((s, r) => s + r.perMonth, 0);
  const spread = recurring.filter((r) => r.every > 1).reduce((s, r) => s + r.perMonth, 0);
  return { rows, late: { n: late.length, amount: total(late) }, due30: { n: due30.length, amount: total(due30) }, monthly, spread, running: monthly + spread, unknown: recurring.filter((r) => r.amount === 0).length };
}

export type SpreadRow = { id: string; vendor: string | null; category: string; spentOn: Date; amount: number; months: number; share: number };

/**
 * What this month really costs: everything paid this month at its full amount, except bills that cover several months, which count one month's share
 * in each month they cover (an insurance paid last October still counts a twelfth now, and one paid this month counts only a twelfth).
 */
export async function costCounted(ownerId: string, asOf: Date, scope: Scope = null): Promise<{ counted: number; plain: number; spreadRows: SpreadRow[]; spreadTotal: number; owed: number }> {
  const range = monthRange(periodKey(asOf))!;
  const [plainAgg, covering] = await Promise.all([
    db.expense.aggregate({ where: { ownerId, ...inProp(scope), spentOn: { gte: range.start, lt: range.end }, coverFrom: null }, _sum: { amount: true } }),
    // A little wider than the month; the exact months are checked below.
    db.expense.findMany({ where: { ownerId, ...inProp(scope), coverFrom: { not: null }, coverTo: { not: null }, AND: [{ coverFrom: { lt: range.end } }, { coverTo: { gte: addDays(range.start, -31) } }] }, orderBy: [{ spentOn: "desc" }, { id: "desc" }], include: { invoice: { select: { id: true } } } }),
  ]);
  // Bills received for a billing period and not paid yet also count in the months of their period.
  const owed = await owedInvoiceShares(ownerId, range.start, range.end, scope);
  const spreadRows = covering
    .map((e): SpreadRow => {
      const months = coverMonths(e.coverFrom!, e.coverTo!);
      // This month's part of the payment (the parts add up to the whole payment, to the rupee).
      const here = sharesOf(e).find((x) => x.month.getTime() === range.start.getTime());
      return { id: e.id, vendor: e.vendor, category: canonicalCategory(e.category), spentOn: e.spentOn, amount: e.amount, months, share: here?.share ?? 0 };
    })
    .filter((r) => r.share > 0);
  const plain = plainAgg._sum.amount ?? 0;
  const spreadTotal = spreadRows.reduce((s, r) => s + r.share, 0);
  const owedTotal = owed.reduce((s, r) => s + r.share, 0);
  return { counted: plain + spreadTotal + owedTotal, plain, spreadRows, spreadTotal, owed: owedTotal };
}

/** A payment's months: day by day over the printed billing period when it paid a bill received for one, else by the months it covers. */
const sharesOf = (e: { amount: number; spentOn: Date; coverFrom: Date | null; coverTo: Date | null; invoice?: { id: string } | null }) =>
  e.invoice && e.coverFrom && e.coverTo ? invoiceShares(e.amount, e.coverFrom, addDays(e.coverTo, -1)) : monthShares(e);

/** The part of each unpaid bill received for a billing period that falls in the months from [from, to), with the property it is for. */
export async function owedInvoiceShares(ownerId: string, from: Date, to: Date, scope: Scope) {
  const rows = await db.billInvoice.findMany({
    where: { ownerId, expenseId: null, periodStart: { lt: to }, periodEnd: { gte: from }, ...(scope ? { bill: inProp(scope) } : {}) },
    select: { amount: true, periodStart: true, periodEnd: true, bill: { select: { propertyId: true } } },
  });
  const out: { month: Date; share: number; propertyId: string | null }[] = [];
  for (const r of rows) for (const s of invoiceShares(r.amount, r.periodStart, r.periodEnd)) if (s.month >= from && s.month < to && s.share > 0) out.push({ month: s.month, share: s.share, propertyId: r.bill.propertyId });
  return out;
}

export type PeriodLine = {
  key: string;
  label: string;
  category: string;
  propertyName: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  spentOn: Date | null;
  total: number;
  /** What this month counts of it */
  share: number;
  paid: boolean;
  /** A small photo to show: an expense's bill photo, or the picture a bill was read from */
  photo: string | null;
};

/**
 * Everything that counts in one month, by the month it is FOR (not the day it was paid): what was paid in the month with no period, each payment's part
 * for a period that touches the month, and each unpaid bill's part for a period that touches it. The shares add up to the month's counted cost.
 */
export async function periodLines(ownerId: string, range: { start: Date; end: Date }, scope: Scope = null): Promise<PeriodLine[]> {
  const [plain, covering, owed] = await Promise.all([
    db.expense.findMany({ where: { ownerId, ...inProp(scope), spentOn: { gte: range.start, lt: range.end }, coverFrom: null }, include: { property: { select: { name: true } }, receipt: { select: { expenseId: true } } }, orderBy: [{ spentOn: "desc" }, { id: "desc" }] }),
    db.expense.findMany({
      where: { ownerId, ...inProp(scope), coverFrom: { not: null }, coverTo: { not: null }, AND: [{ coverFrom: { lt: range.end } }, { coverTo: { gte: addDays(range.start, -31) } }] },
      include: { property: { select: { name: true } }, receipt: { select: { expenseId: true } }, invoice: { select: { id: true } } },
      orderBy: [{ spentOn: "desc" }, { id: "desc" }],
    }),
    db.billInvoice.findMany({
      where: { ownerId, expenseId: null, periodStart: { lt: range.end }, periodEnd: { gte: range.start }, ...(scope ? { bill: inProp(scope) } : {}) },
      include: { bill: { select: { name: true, category: true, property: { select: { name: true } } } } },
      orderBy: { periodStart: "asc" },
    }),
  ]);
  // A picture shows as a small photo; a PDF has none.
  const docIds = owed.map((i) => i.docId).filter((d): d is string => !!d);
  const imageDocs = new Set((docIds.length ? await db.billDoc.findMany({ where: { id: { in: docIds }, mime: { startsWith: "image/" } }, select: { id: true } }) : []).map((d) => d.id));
  const lines: PeriodLine[] = [];
  for (const e of plain) lines.push({ key: `e${e.id}`, label: e.vendor ?? canonicalCategory(e.category), category: canonicalCategory(e.category), propertyName: e.property?.name ?? null, periodStart: null, periodEnd: null, spentOn: e.spentOn, total: e.amount, share: e.amount, paid: true, photo: e.receipt ? `/expenses/${e.id}/bill` : null });
  for (const e of covering) {
    const here = sharesOf(e).find((x) => x.month.getTime() === range.start.getTime());
    if (!here || here.share <= 0) continue;
    lines.push({ key: `e${e.id}`, label: e.vendor ?? canonicalCategory(e.category), category: canonicalCategory(e.category), propertyName: e.property?.name ?? null, periodStart: e.coverFrom, periodEnd: e.coverTo ? addDays(e.coverTo, -1) : null, spentOn: e.spentOn, total: e.amount, share: here.share, paid: true, photo: e.receipt ? `/expenses/${e.id}/bill` : null });
  }
  for (const i of owed) {
    const here = invoiceShares(i.amount, i.periodStart, i.periodEnd).find((x) => x.month.getTime() === range.start.getTime());
    if (!here || here.share <= 0) continue;
    lines.push({ key: `i${i.id}`, label: i.bill.name, category: canonicalCategory(i.bill.category), propertyName: i.bill.property?.name ?? null, periodStart: i.periodStart, periodEnd: i.periodEnd, spentOn: null, total: i.amount, share: here.share, paid: false, photo: i.docId && imageDocs.has(i.docId) ? `/bills/doc/${i.docId}` : null });
  }
  return lines;
}

/** One month's cost of one payment: what the month really costs, with a big bill spread over the months it covers. */
export type CostRow = { monthStart: Date; propertyId: string | null; amount: number };

/**
 * What each month in [from, to) really costs, row by row (so a caller can add them up per month, per property or all together). A payment that
 * covers several months counts its share in each month it covers (an insurance paid last October still counts a twelfth now); everything else
 * counts in full in the month it was paid. `from` and `to` are the first days of months.
 */
export async function monthlyCostRows(ownerId: string, from: Date, to: Date, scope: Scope = null): Promise<CostRow[]> {
  const [plain, covering] = await Promise.all([
    db.expense.findMany({ where: { ownerId, ...inProp(scope), spentOn: { gte: from, lt: to }, coverFrom: null }, select: { amount: true, spentOn: true, propertyId: true } }),
    // A little wider than the window; the exact months are picked below.
    db.expense.findMany({
      where: { ownerId, ...inProp(scope), coverFrom: { not: null }, coverTo: { not: null }, AND: [{ coverFrom: { lt: to } }, { coverTo: { gte: addDays(from, -31) } }] },
      select: { amount: true, spentOn: true, coverFrom: true, coverTo: true, propertyId: true, invoice: { select: { id: true } } },
    }),
  ]);
  const rows: CostRow[] = [];
  for (const s of await owedInvoiceShares(ownerId, from, to, scope)) rows.push({ monthStart: s.month, propertyId: s.propertyId, amount: s.share });
  for (const e of plain) for (const s of monthShares({ ...e, coverFrom: null, coverTo: null })) rows.push({ monthStart: s.month, propertyId: e.propertyId, amount: s.share });
  for (const e of covering) for (const s of sharesOf(e)) if (s.month >= from && s.month < to && s.share > 0) rows.push({ monthStart: s.month, propertyId: e.propertyId, amount: s.share });
  return rows;
}

// ---------- Everything the dashboard tiles show ----------

export async function moneyOverview(ownerId: string, asOf: Date, scope: Scope = null) {
  const range = monthRange(periodKey(asOf))!;
  // This month's rent charges must exist before the month is added up.
  await syncRentCharges(ownerId).catch(() => undefined);
  const [depParts, cash, held, beds, food, dep, collectedAgg, spentAgg, expectedAgg, lastClose, leak, profits, unmatched, brief, billsInfo, cost, revenueMonthRows] = await Promise.all([
    depositParts(ownerId, range.start, range.end, scope),
    cashPosition(ownerId, asOf, undefined, scope),
    caretakerCash(ownerId, asOf, scope),
    bedsView(ownerId, undefined, scope),
    foodView(ownerId, asOf, scope),
    depositsView(ownerId, scope),
    db.payment.aggregate({ where: { tenant: { ownerId, ...inProp(scope) }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { ownerId, ...inProp(scope), spentOn: { gte: range.start, lt: range.end } }, _sum: { amount: true } }),
    db.tenant.aggregate({ where: { ownerId, ...inProp(scope), status: { in: LIVE } }, _sum: { monthlyRent: true } }),
    scope ? Promise.resolve(null) : db.dayClose.findFirst({ where: { ownerId, cashCounted: { not: null } }, orderBy: { day: "desc" } }),
    leakageView(ownerId, asOf, scope),
    profitView(ownerId, asOf, scope),
    unmatchedView(ownerId),
    briefingView(ownerId, asOf, scope),
    billsView(ownerId, asOf, scope),
    costCounted(ownerId, asOf, scope),
    revenueRows(ownerId, range.start, range.end, scope),
  ]);
  const revenue = revenueMonthRows.reduce((s, r) => s + r.amount, 0);
  const depositIn = [...depParts.values()].reduce((s, v) => s + v, 0);
  const collected = (collectedAgg._sum.amount ?? 0) - depositIn;
  const spent = spentAgg._sum.amount ?? 0;
  const heldTotal = held.reduce((s, h) => s + h.amount, 0);
  return {
    range,
    collected,
    depositIn,
    expected: expectedAgg._sum.monthlyRent ?? 0,
    spent,
    profit: collected - spent,
    // The same month with each big bill spread over the months it covers: what the PG earns in a normal month
    bills: billsInfo,
    cost,
    // What this month earned (rent and charges for the month, paid or not) and what is still to come in for it
    revenue,
    toCollect: Math.max(0, revenue - collected),
    // Profit: what the month earned minus what the month cost
    normalProfit: revenue - cost.counted,
    cash,
    lastClose,
    held,
    heldTotal,
    oldestHeldDays: held.reduce((m, h) => Math.max(m, h.oldestDays), 0),
    beds,
    food,
    deposits: dep,
    leak,
    profits,
    unmatched,
    brief,
  };
}

export type MoneyKind = "bills" | "leakage" | "depositin" | "profitability" | "unmatched" | "dues" | "cash" | "caretaker" | "vacancy" | "profit" | "food" | "deposits" | "collected" | "expenses" | "occupancy";
export const MONEY_KINDS: MoneyKind[] = ["leakage", "depositin", "profitability", "unmatched", "dues", "cash", "caretaker", "vacancy", "profit", "food", "deposits", "collected", "expenses", "occupancy", "bills"];
