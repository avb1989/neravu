import "server-only";
import { db } from "./db";
import { bedsView, leakageView } from "./money";
import { ownerReplaceWatch } from "./replace-watch-server";
import { diffDays, today } from "./dates";
import { emptyBedTip, jobRisk, jobTip, overDepositTip, rankTips, repairTip, type Tip } from "./tips";

const SHARED_ITEMS = ["GEYSER", "RO", "PUMP", "INVERTER", "WASHER", "ROUTER"];
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/** The tips for this owner, strongest first, without the ones they chose "Not now" on. */
export async function ownerTips(ownerId: string, now = new Date()): Promise<Tip[]> {
  const asOf = today(now);
  const [tenants, leak, beds, rooms, history, repairs, jobs, hidden] = await Promise.all([
    db.tenant.findMany({
      where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, name: true, monthlyRent: true, deposit: true, status: true, moveOutDate: true, propertyId: true, bed: { select: { room: { select: { number: true } } } } },
    }),
    leakageView(ownerId, asOf),
    bedsView(ownerId, asOf),
    db.room.findMany({ where: { property: { ownerId } }, select: { number: true, sharing: true, propertyId: true } }),
    db.bed.findMany({
      where: { room: { property: { ownerId } } },
      select: { room: { select: { sharing: true } }, tenants: { select: { moveInDate: true, moveOutDate: true }, orderBy: { moveInDate: "asc" } } },
    }),
    ownerReplaceWatch(ownerId, now),
    db.recurringJob.findMany({ where: { ownerId, active: true, nextDue: { lt: new Date(asOf.getTime() - 14 * 86400000) } }, select: { id: true, title: true, everyDays: true, nextDue: true, cost: true, propertyId: true } }),
    db.tipDismissal.findMany({ where: { ownerId, until: { gt: now } }, select: { key: true } }),
  ]);

  const pgMonthlyRent = tenants.reduce((s, t) => s + t.monthlyRent, 0);
  const tips: (Tip | null)[] = [];

  // 1. Tenants who owe more than the deposit that covers them.
  const owed = new Map<string, number>();
  for (const r of leak.rows) if (!r.left && r.kind !== "DEPOSIT") owed.set(r.tenantId, (owed.get(r.tenantId) ?? 0) + r.amount);
  for (const t of tenants) {
    const o = owed.get(t.id) ?? 0;
    if (o > t.deposit) {
      const noticeInDays = t.status === "NOTICE" && t.moveOutDate ? diffDays(t.moveOutDate, asOf) : null;
      tips.push(overDepositTip({ id: t.id, name: t.name, owed: o, deposit: t.deposit, monthlyRent: t.monthlyRent, noticeInDays, pgMonthlyRent, tenants: tenants.length }));
    }
  }

  // 2. Beds empty for a long time: the longest one in each room, with how fast that kind of room usually fills.
  const sharingOf = new Map(rooms.map((r) => [`${r.propertyId}|${r.number}`, r.sharing]));
  const gaps = new Map<number, number[]>();
  for (const b of history) {
    for (let k = 1; k < b.tenants.length; k++) {
      const prev = b.tenants[k - 1], next = b.tenants[k];
      if (!prev.moveOutDate || !next.moveInDate) continue;
      const gap = diffDays(next.moveInDate, prev.moveOutDate);
      if (gap >= 0 && gap < 365 && diffDays(asOf, next.moveInDate) <= 365) gaps.set(b.room.sharing, [...(gaps.get(b.room.sharing) ?? []), gap]);
    }
  }
  const totalBeds = beds.total;
  const perRoom = new Map<string, { propertyId: string; room: string; bedId: string; days: number; rent: number }>();
  for (const p of beds.properties) {
    for (const b of p.beds) {
      if (b.tenant) continue;
      const key = `${p.id}|${b.room}`;
      const cur = perRoom.get(key);
      if (!cur || b.vacantDays > cur.days) perRoom.set(key, { propertyId: p.id, room: b.room, bedId: b.id, days: b.vacantDays, rent: b.rent });
    }
  }
  const empties = [...perRoom.values()].sort((a, b) => b.rent * b.days - a.rent * a.days).slice(0, 2);
  for (const e of empties) {
    const sharing = sharingOf.get(`${e.propertyId}|${e.room}`) ?? 1;
    const samples = gaps.get(sharing) ?? [];
    tips.push(emptyBedTip({ id: e.bedId, room: e.room, sharing, days: e.days, rent: e.rent, totalBeds, pgMonthlyRent, typicalGapDays: samples.length >= 3 ? median(samples) : null }));
  }

  // 3. Appliances that keep needing repairs.
  for (const r of repairs) {
    const shared = SHARED_ITEMS.includes(r.item) || !r.room;
    const people = shared
      ? tenants.filter((t) => !r.propertyId || t.propertyId === r.propertyId).length
      : tenants.filter((t) => t.propertyId === r.propertyId && t.bed?.room.number === r.room).length;
    tips.push(repairTip({ item: r.item, room: r.room, repairs: r.repairs, spent: r.spent, price: r.price, pct: r.pct, recent: r.recent, level: r.level, people: Math.max(1, people), sharedBy: shared }));
  }

  // 4. Routine jobs that are long overdue.
  for (const j of jobs) {
    const people = tenants.filter((t) => !j.propertyId || t.propertyId === j.propertyId).length;
    tips.push(jobTip({ id: j.id, title: j.title, overdueDays: diffDays(asOf, j.nextDue), everyDays: j.everyDays, cost: j.cost, people: Math.max(1, people), risk: jobRisk(j.title), pgMonthlyRent }));
  }

  const hide = new Set(hidden.map((h) => h.key));
  return rankTips(tips.filter((t) => !t || !hide.has(t.id)));
}
