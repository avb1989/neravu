import "server-only";
import { db } from "./db";

/**
 * Is the property set up enough to hand its "I already live here" link to tenants? It needs rooms, every room needs a rent, and every room needs
 * all its beds (as many as people it sleeps). Otherwise tenants could not find their bed, or would be shown a wrong rent.
 */
export async function propertyReady(propertyId: string): Promise<{ ready: boolean; rooms: number }> {
  const rooms = await db.room.findMany({ where: { propertyId }, select: { sharing: true, rent: true, _count: { select: { beds: true } } } });
  const ready = rooms.length > 0 && rooms.every((r) => r.rent > 0 && r.sharing > 0 && r._count.beds >= r.sharing);
  return { ready, rooms: rooms.length };
}
