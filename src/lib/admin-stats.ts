import "server-only";
import { db } from "./db";

const DAY = 86_400_000;
const since = (days: number) => new Date(Date.now() - days * DAY);

/** A percentage for display: 0 when there is nothing to divide by. */
export const pct = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export const STAGES = ["PROSPECT", "PILOT", "PAYING", "PAUSED", "CHURNED"] as const;
export type Stage = (typeof STAGES)[number];
export const isStage = (s: string): s is Stage => (STAGES as readonly string[]).includes(s);

const n = (v: unknown) => Number(v ?? 0);

/** Owner ids that signed in (owner or any caretaker) in the last `days` days. */
export async function activeOwnerIds(days: number): Promise<Set<string>> {
  const cut = since(days);
  const [owners, staff] = await Promise.all([
    db.owner.findMany({ where: { lastLoginAt: { gte: cut } }, select: { id: true } }),
    db.staff.findMany({ where: { lastLoginAt: { gte: cut } }, select: { ownerId: true } }),
  ]);
  return new Set([...owners.map((o) => o.id), ...staff.map((s) => s.ownerId)]);
}

/** Per owner: what they have set up and used. The base of the funnel and of the owners table. */
export async function ownerUsage() {
  const cut30 = since(30);
  const [props, beds, tenants, staff, pay, exp, rem] = await Promise.all([
    db.property.groupBy({ by: ["ownerId"], _count: { _all: true } }),
    db.$queryRaw<{ ownerId: string; n: bigint }[]>`SELECT p."ownerId", count(b.id) AS n FROM "Bed" b JOIN "Room" r ON r.id = b."roomId" JOIN "Property" p ON p.id = r."propertyId" GROUP BY p."ownerId"`,
    db.tenant.groupBy({ by: ["ownerId"], where: { status: { in: ["ACTIVE", "NOTICE"] } }, _count: { _all: true } }),
    db.staff.groupBy({ by: ["ownerId"], where: { active: true }, _count: { _all: true } }),
    db.$queryRaw<{ ownerId: string; c: bigint; total: bigint; last30: bigint; last30n: bigint }[]>`SELECT t."ownerId", count(*) AS c, coalesce(sum(p.amount),0) AS total,
      coalesce(sum(p.amount) FILTER (WHERE p."paidOn" >= ${cut30}),0) AS last30, count(*) FILTER (WHERE p."paidOn" >= ${cut30}) AS last30n
      FROM "Payment" p JOIN "Tenant" t ON t.id = p."tenantId" WHERE p.amount > 0 GROUP BY t."ownerId"`,
    db.expense.groupBy({ by: ["ownerId"], _count: { _all: true } }),
    db.reminderLog.groupBy({ by: ["ownerId"], where: { status: "SENT" }, _count: { _all: true } }),
  ]);
  const map = <T,>(rows: T[], key: (r: T) => string) => new Map(rows.map((r) => [key(r), r]));
  const P = map(props, (r) => r.ownerId), B = map(beds, (r) => r.ownerId), T = map(tenants, (r) => r.ownerId), S = map(staff, (r) => r.ownerId);
  const Y = map(pay, (r) => r.ownerId), E = map(exp, (r) => r.ownerId), R = map(rem, (r) => r.ownerId);
  return (id: string) => ({
    properties: P.get(id)?._count._all ?? 0,
    beds: n(B.get(id)?.n),
    tenants: T.get(id)?._count._all ?? 0,
    staff: S.get(id)?._count._all ?? 0,
    payments: n(Y.get(id)?.c),
    paid30: n(Y.get(id)?.last30),
    payments30: n(Y.get(id)?.last30n),
    expenses: E.get(id)?._count._all ?? 0,
    reminders: R.get(id)?._count._all ?? 0,
  });
}

export async function overview() {
  const [owners, usage, active7, active30, stageRows, totals, recent] = await Promise.all([
    db.owner.findMany({ select: { id: true, createdAt: true, upiId: true } }),
    ownerUsage(),
    activeOwnerIds(7),
    activeOwnerIds(30),
    db.owner.groupBy({ by: ["adminStage"], _count: { _all: true } }),
    Promise.all([
      db.property.count(),
      db.tenant.count({ where: { status: { in: ["ACTIVE", "NOTICE"] } } }),
      db.staff.count({ where: { active: true } }),
      db.expense.count({ where: { createdAt: { gte: since(30) } } }),
      db.complaint.count({ where: { status: { not: "CLOSED" } } }),
      db.reminderLog.count({ where: { status: "SENT", sentAt: { gte: since(7) } } }),
    ]),
    db.owner.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, name: true, businessName: true, phone: true, createdAt: true, adminStage: true } }),
  ]);
  const rows = owners.map((o) => ({ ...o, u: usage(o.id) }));
  const funnel = [
    { label: "Signed up", n: rows.length },
    { label: "Added a property", n: rows.filter((r) => r.u.properties > 0).length },
    { label: "Added tenants", n: rows.filter((r) => r.u.tenants > 0).length },
    { label: "Set a UPI ID", n: rows.filter((r) => !!r.upiId).length },
    { label: "Recorded a payment", n: rows.filter((r) => r.u.payments > 0).length },
    { label: "Recorded an expense", n: rows.filter((r) => r.u.expenses > 0).length },
    { label: "Sent a reminder", n: rows.filter((r) => r.u.reminders > 0).length },
  ];
  const stages = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage | "NONE", number>;
  stages.NONE = 0;
  for (const r of stageRows) stages[(r.adminStage && isStage(r.adminStage) ? r.adminStage : "NONE") as Stage | "NONE"] += r._count._all;
  const [properties, tenants, staff, expenses30, openRepairs, reminders7] = totals;
  return {
    owners: rows.length,
    new7: rows.filter((r) => r.createdAt >= since(7)).length,
    new30: rows.filter((r) => r.createdAt >= since(30)).length,
    active7: rows.filter((r) => active7.has(r.id)).length,
    active30: rows.filter((r) => active30.has(r.id)).length,
    properties,
    tenants,
    staff,
    beds: rows.reduce((s, r) => s + r.u.beds, 0),
    paid30: rows.reduce((s, r) => s + r.u.paid30, 0),
    payments30: rows.reduce((s, r) => s + r.u.payments30, 0),
    expenses30,
    openRepairs,
    reminders7,
    funnel,
    stages,
    recent,
  };
}
