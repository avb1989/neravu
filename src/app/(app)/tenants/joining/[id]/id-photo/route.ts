import { db } from "@/lib/db";
import { maybeThumb } from "@/lib/thumb";
import { requireCap } from "@/lib/auth";

/** The ID proof photo someone sent with their Join form. Owner only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await requireCap("tenants.manage");
  const { id } = await params;
  const r = await db.joinRequest.findFirst({ where: { id, ownerId: owner.id }, select: { idPhoto: true, idPhotoMime: true } });
  if (!r?.idPhoto || !r.idPhotoMime) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, r.idPhoto, r.idPhotoMime);
  return new Response(img.data, {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}
