import "server-only";
import { db } from "./db";
import { today } from "./dates";
import { idCounts, phoneCounts, stayFlags, type StayClaim, type StayContext, type StayFlag } from "./stay-review";

export type WaitingClaim = StayClaim & {
  propertyName: string;
  idType: string | null;
  idPhotoMime: string | null;
  createdAt: Date;
  leaveDate: Date | null;
  flags: StayFlag[];
};

/** The current tenants who have sent their details and wait for the manager, each with its flags. */
export async function loadWaitingClaims(ownerId: string): Promise<{ claims: WaitingClaim[]; ctx: StayContext }> {
  const rows = await db.joinRequest.findMany({
    where: { ownerId, status: "PENDING", existing: true },
    include: { property: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const [beds, staying] = await Promise.all([
    db.bed.findMany({ where: { id: { in: rows.map((r) => r.bedId).filter((x): x is string => !!x) } }, select: { id: true, label: true, room: { select: { number: true, rent: true } } } }),
    db.tenant.findMany({ where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } }, select: { phone: true, idNumber: true } }),
  ]);
  const bed = new Map(beds.map((b) => [b.id, b]));
  const ctx: StayContext = {
    tenantIds: new Set(staying.map((s) => s.idNumber?.replace(/\s+/g, "")).filter((x): x is string => !!x)),
    tenantPhones: new Set(staying.map((s) => s.phone.replace(/\D/g, "").slice(-10))),
    waitingIds: idCounts(rows.map((r) => r.idNumber)),
    waitingPhones: phoneCounts(rows.map((r) => r.phone)),
    today: today(),
  };
  const claims = rows.map((r) => {
    const b = r.bedId ? bed.get(r.bedId) : undefined;
    const c: StayClaim = {
      id: r.id,
      name: r.name,
      phone: r.phone,
      idNumber: r.idNumber,
      roomNumber: b?.room.number ?? "?",
      bedLabel: b?.label ?? "?",
      listedRent: b?.room.rent ?? 0,
      rent: r.claimedRent ?? 0,
      deposit: r.claimedDeposit ?? 0,
      moveInDate: r.moveInDate,
    };
    return { ...c, propertyName: r.property.name, idType: r.idType, idPhotoMime: r.idPhotoMime, createdAt: r.createdAt, leaveDate: r.leaveDate, flags: stayFlags(c, ctx) };
  });
  return { claims, ctx };
}
