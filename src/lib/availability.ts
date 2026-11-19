import "server-only";
import { db } from "./db";

export type Availability = { sharing: number; free: number; fromRent: number };

/** Free beds per sharing type for one property, cheapest rent first. For the public enquiry page. */
export async function availability(propertyId: string): Promise<Availability[]> {
  const rooms = await db.room.findMany({
    where: { propertyId },
    select: {
      sharing: true,
      rent: true,
      beds: { select: { tenants: { where: { status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true } } } },
    },
  });
  const by = new Map<number, Availability>();
  for (const r of rooms) {
    const free = r.beds.filter((b) => b.tenants.length === 0).length;
    if (free === 0) continue;
    const cur = by.get(r.sharing);
    if (cur) {
      cur.free += free;
      cur.fromRent = Math.min(cur.fromRent, r.rent);
    } else by.set(r.sharing, { sharing: r.sharing, free, fromRent: r.rent });
  }
  return [...by.values()].sort((a, b) => a.sharing - b.sharing);
}

export type FreeingSoon = { sharing: number; date: Date; n: number; rent: number };

/**
 * Beds that come free soon: a tenant on notice with a move-out date in the next 60 days. Shown as "free from <date>"
 * wherever empty beds are shared, so a new tenant can be found before the old one leaves.
 */
export async function freeingSoon(propertyId: string, asOf: Date = new Date()): Promise<FreeingSoon[]> {
  const until = new Date(asOf.getTime() + 60 * 86400_000);
  const leaving = await db.tenant.findMany({
    where: { propertyId, status: "NOTICE", moveOutDate: { gt: asOf, lte: until }, bedId: { not: null } },
    select: { moveOutDate: true, bed: { select: { room: { select: { sharing: true, rent: true } } } } },
    orderBy: { moveOutDate: "asc" },
  });
  const by = new Map<string, FreeingSoon>();
  for (const l of leaving) {
    if (!l.bed || !l.moveOutDate) continue;
    const key = `${l.bed.room.sharing}:${l.moveOutDate.toISOString().slice(0, 10)}`;
    const cur = by.get(key);
    if (cur) cur.n += 1;
    else by.set(key, { sharing: l.bed.room.sharing, date: l.moveOutDate, n: 1, rent: l.bed.room.rent });
  }
  return [...by.values()];
}
