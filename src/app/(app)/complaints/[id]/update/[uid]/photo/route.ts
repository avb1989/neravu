import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";

/** A proof photo a fixer sent on WhatsApp. Owner and caretakers only. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; uid: string }> }) {
  const { id, uid } = await params;
  const { owner } = await requireActor();
  const u = await db.maintenanceUpdate.findFirst({ where: { id: uid, complaintId: id, complaint: { ownerId: owner.id } }, select: { photo: true, photoMime: true } });
  if (!u?.photo || !u.photoMime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(u.photo), {
    headers: { "Content-Type": u.photoMime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
