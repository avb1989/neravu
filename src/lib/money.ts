import "server-only";
import { db } from "./db";
import { addDays, diffDays, monthRange, periodKey, today } from "./dates";
import { canonicalCategory } from "./format";
import { tenantBalances } from "./ledger";
import { depositPortions, ageDays, bedDays, costPerHead, expectedCash, FOOD_CATEGORIES, isCashRefund, perDay, splitByWeight, unpaidByCharge, vacancyCost } from "./money-calc";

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

export type BedRow = { id: string; room: string; label: string; rent: number; tenant: { id: string; name: string } | null; vacantSince: Date | null; vacantDays: number };
export type PropertyBeds = { id: string; name: string; beds: BedRow[]; occupied: number };
export type BedsView = { avgVacantDays: number; properties: PropertyBeds[]; total: number; occupied: number; vacant: number; vacantRent: number; vacantPerDay: number; occupancy: number };

export async function bedsView(ownerId: string, asOf: Date = today()): Promise<BedsView> {
  const props = await db.property.findMany({
    where: { ownerId },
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

// ---------- Earnings: money collected without deposits ----------

/** Deposit part of every payment made in [from, to): payment id -> rupees that were deposit. */
export async function depositParts(ownerId: string, from: Date, to: Date): Promise<Map<number, number>> {
  const tenants = await db.tenant.findMany({
    where: { ownerId, payments: { some: { paidOn: { gte: from, lt: to }, amount: { gt: 0 } } } },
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

export async function monthMoney(ownerId: string, asOf: Date) {
  const range = monthRange(periodKey(asOf))!;
  const [parts, pays, spends] = await Promise.all([
    depositParts(ownerId, range.start, range.end),
    db.payment.findMany({
      where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } },
      include: { tenant: { select: { id: true, name: true } } },
      orderBy: [{ paidOn: "desc" }, { id: "desc" }],
    }),
    db.expense.findMany({ where: { ownerId, spentOn: { gte: range.start, lt: range.end } }, orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }] }),
  ]);
  const ins = pays.map((p): InRow => ({ id: p.id, tenantId: p.tenant.id, tenant: p.tenant.name, paidOn: p.paidOn, method: p.method, amount: p.amount, dep: parts.get(p.id) ?? 0, by: p.recordedByName }));
  const outs = spends.map((e): OutRow => ({ id: e.id, category: canonicalCategory(e.category), spentOn: e.spentOn, vendor: e.vendor, note: e.note, paidBy: e.paidBy, amount: e.amount, by: e.addedByName }));
  return { range, ins, outs, totalIn: ins.reduce((s, r) => s + r.amount - r.dep, 0), totalDeposit: ins.reduce((s, r) => s + r.dep, 0), totalOut: outs.reduce((s, r) => s + r.amount, 0) };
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

// ---------- Revenue leakage ----------

export type LeakKind = "RENT" | "DEPOSIT" | "OTHER";
export type LeakRow = { key: string; left: boolean; tenantId: string; name: string; where: string; kind: LeakKind; label: string; since: Date; amount: number };
export type DiscountRow = { tenantId: string; name: string; where: string; roomRent: number; agreed: number; amount: number };

/**
 * Where money is slipping away, with every rupee tied to a tenant and a charge: rent not paid, deposit not
 * collected, other charges not paid (they add up to the dues), and rent agreed below the room's rate.
 */
export async function leakageView(ownerId: string, asOf: Date) {
  const tenants = await db.tenant.findMany({
    where: { ownerId },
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
    const paid = t.payments.reduce((s, p) => s + p.amount, 0);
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

export type RoomProfit = { id: string; number: string; beds: number; occupied: number; collected: number; cost: number; profit: number };
export type PropertyProfit = { id: string; name: string; beds: number; occupied: number; collected: number; otherCollected: number; own: number; shared: number; cost: number; profit: number; rooms: RoomProfit[] };

/**
 * This month, per property and room: money collected from the people in it, and the costs it carries (its own
 * expenses plus a share of shared ones, split by beds; a property's cost is split over its rooms by occupied beds).
 */
export async function profitView(ownerId: string, asOf: Date): Promise<{ properties: PropertyProfit[]; collected: number; cost: number; profit: number }> {
  const range = monthRange(periodKey(asOf))!;
  const [parts, props, pays, spends] = await Promise.all([
    depositParts(ownerId, range.start, range.end),
    db.property.findMany({
      where: { ownerId },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, rooms: { orderBy: { number: "asc" }, select: { id: true, number: true, beds: { select: { id: true, tenants: { where: { status: { in: LIVE } }, select: { id: true }, take: 1 } } } } } },
    }),
    db.payment.findMany({ where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, select: { id: true, amount: true, tenant: { select: { propertyId: true, bedId: true } } } }),
    db.expense.findMany({ where: { ownerId, spentOn: { gte: range.start, lt: range.end } }, select: { amount: true, propertyId: true } }),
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
      return { id: x.r.id, number: x.r.number, beds: x.r.beds.length, occupied: x.occupied, collected, cost: costParts[k], profit: collected - costParts[k] };
    });
    const collected = mine.reduce((s, y) => s + y.amount, 0);
    return { id: p.id, name: p.name, beds: bedCounts[i], occupied: roomsRaw.reduce((n, x) => n + x.occupied, 0), collected, otherCollected: collected - rooms.reduce((s, x) => s + x.collected, 0), own, shared: sharedParts[i], cost, profit: collected - cost, rooms };
  });
  const collected = properties.reduce((s, p) => s + p.collected, 0);
  const cost = properties.reduce((s, p) => s + p.cost, 0);
  return { properties, collected, cost, profit: collected - cost };
}

// ---------- Collection autopilot: what Neravu did for you this month ----------

export type AutoRow = { id: string; name: string; at: Date; detail: string };
export async function autopilotView(ownerId: string, asOf: Date) {
  const range = monthRange(periodKey(asOf))!;
  const [logs, pays, balances] = await Promise.all([
    db.reminderLog.findMany({ where: { ownerId, sentAt: { gte: range.start, lt: range.end } }, include: { tenant: { select: { name: true } } }, orderBy: { sentAt: "desc" } }),
    db.payment.findMany({ where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, include: { tenant: { select: { id: true, name: true } } }, orderBy: { paidOn: "desc" } }),
    tenantBalances(ownerId),
  ]);
  const remSent = logs.filter((l) => l.status === "SENT").map((l): AutoRow => ({ id: l.id, name: l.tenant?.name ?? "-", at: l.sentAt, detail: l.kind }));
  const remFailed = logs.filter((l) => l.status !== "SENT").map((l): AutoRow => ({ id: l.id, name: l.tenant?.name ?? "-", at: l.sentAt, detail: l.detail ?? l.kind }));
  const rcSent = pays.filter((p) => p.receiptStatus === "SENT").map((p): AutoRow => ({ id: String(p.id), name: p.tenant.name, at: p.paidOn, detail: String(p.amount) }));
  const rcFailed = pays.filter((p) => p.receiptStatus && p.receiptStatus !== "SENT").map((p): AutoRow => ({ id: String(p.id), name: p.tenant.name, at: p.paidOn, detail: p.receiptStatus! }));
  // Paid something this month but still owe: partial payers.
  const paidThisMonth = new Map<string, { name: string; paid: number }>();
  for (const p of pays) paidThisMonth.set(p.tenant.id, { name: p.tenant.name, paid: (paidThisMonth.get(p.tenant.id)?.paid ?? 0) + p.amount });
  const partial = [...paidThisMonth].filter(([id]) => (balances.get(id)?.outstanding ?? 0) > 0).map(([id, v]) => ({ id, name: v.name, paid: v.paid, owes: balances.get(id)!.outstanding }));
  return { remSent, remFailed, rcSent, rcFailed, partial };
}

// ---------- The owner's morning briefing ----------

export async function briefingView(ownerId: string, asOf: Date) {
  const balances = await tenantBalances(ownerId);
  const [newLeads, moveOuts, complaints] = await Promise.all([
    db.lead.count({ where: { ownerId, status: "NEW" } }),
    db.tenant.findMany({ where: { ownerId, status: "NOTICE", moveOutDate: { lte: asOf } }, select: { id: true, name: true } }),
    db.complaint.findMany({ where: { ownerId, status: { in: ["OPEN", "IN_PROGRESS"] } }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "asc" } }),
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

// ---------- Everything the dashboard tiles show ----------

export async function moneyOverview(ownerId: string, asOf: Date) {
  const range = monthRange(periodKey(asOf))!;
  const [depParts, cash, held, beds, food, dep, collectedAgg, spentAgg, expectedAgg, lastClose, leak, profits, unmatched, auto, brief] = await Promise.all([
    depositParts(ownerId, range.start, range.end),
    cashPosition(ownerId, asOf),
    caretakerCash(ownerId, asOf),
    bedsView(ownerId),
    foodView(ownerId, asOf),
    depositsView(ownerId),
    db.payment.aggregate({ where: { tenant: { ownerId }, paidOn: { gte: range.start, lt: range.end }, amount: { gt: 0 } }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { ownerId, spentOn: { gte: range.start, lt: range.end } }, _sum: { amount: true } }),
    db.tenant.aggregate({ where: { ownerId, status: { in: LIVE } }, _sum: { monthlyRent: true } }),
    db.dayClose.findFirst({ where: { ownerId, cashCounted: { not: null } }, orderBy: { day: "desc" } }),
    leakageView(ownerId, asOf),
    profitView(ownerId, asOf),
    unmatchedView(ownerId),
    autopilotView(ownerId, asOf),
    briefingView(ownerId, asOf),
  ]);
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
    auto,
    brief,
  };
}

export type MoneyKind = "leakage" | "autopilot" | "profitability" | "unmatched" | "dues" | "cash" | "caretaker" | "vacancy" | "profit" | "food" | "deposits" | "collected" | "expenses" | "occupancy";
export const MONEY_KINDS: MoneyKind[] = ["leakage", "autopilot", "profitability", "unmatched", "dues", "cash", "caretaker", "vacancy", "profit", "food", "deposits", "collected", "expenses", "occupancy"];
