import "server-only";
import { db } from "./db";
import { roomFits, roomGender } from "./room-status";

/**
 * After a tenant is put in a bed: if the room is meant for the other gender, keep a note
 * (who did it, which room) so the owner can check later. It never blocks the move.
 */
export async function noteRoomGenderMismatch(ownerId: string, tenantId: string, tenantGender: string | null, bedId: string, byName: string): Promise<void> {
  if (tenantGender !== "MALE" && tenantGender !== "FEMALE") return;
  const room = await db.room.findFirst({
    where: { beds: { some: { id: bedId } }, property: { ownerId } },
    include: { beds: { include: { tenants: { where: { status: { in: ["ACTIVE", "NOTICE"] }, id: { not: tenantId } }, select: { gender: true } } } } },
  });
  if (!room) return;
  const view = { gender: room.gender, occupantGenders: room.beds.flatMap((b) => b.tenants.map((t) => t.gender)) };
  if (roomFits(view, tenantGender)) return;
  await db.roomGenderOverride.create({ data: { ownerId, tenantId, roomNumber: room.number, roomGender: roomGender(view)!, tenantGender, byName } });
}
