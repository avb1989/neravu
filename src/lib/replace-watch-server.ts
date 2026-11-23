import "server-only";
import { db } from "./db";
import { replaceWatch, type WatchRow } from "./replace-watch";

/** The appliances of this owner where repairs are adding up (see replace-watch.ts). Empty most of the time, by design. */
export async function ownerReplaceWatch(ownerId: string, now = new Date()): Promise<(WatchRow & { propertyName: string | null })[]> {
  const since = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
  const [complaints, properties] = await Promise.all([
    db.complaint.findMany({
      where: { ownerId, createdAt: { gte: since } },
      select: {
        id: true, propertyId: true, title: true, details: true, transcript: true, translatedTranscript: true,
        actualCost: true, estimatedCost: true, createdAt: true,
        tenant: { select: { bed: { select: { room: { select: { number: true } } } } } },
      },
    }),
    db.property.findMany({ where: { ownerId }, select: { id: true, name: true } }),
  ]);
  const names = new Map(properties.map((p) => [p.id, p.name]));
  const rows = replaceWatch(
    complaints.map((c) => ({
      id: c.id, propertyId: c.propertyId, room: c.tenant?.bed?.room.number ?? null, title: c.title, details: c.details,
      transcript: c.transcript, translatedTranscript: c.translatedTranscript, cost: c.actualCost ?? c.estimatedCost ?? null, createdAt: c.createdAt,
    })),
    now,
  );
  return rows.map((r) => ({ ...r, propertyName: r.propertyId ? (names.get(r.propertyId) ?? null) : null }));
}
