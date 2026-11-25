import { db } from "@/lib/db";
import { maybeThumb } from "@/lib/thumb";
import { requireActor } from "@/lib/auth";
import { downloadHeaders } from "@/lib/download-name";

/** A photo a tenant attached to a complaint. Owner and caretakers (they fix things). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { photo: true, photoMime: true } });
  if (!c?.photo || !c.photoMime) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, c.photo, c.photoMime);
  return new Response(img.data, {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", ...downloadHeaders(req, img.mime, "repair-photo") },
  });
}
