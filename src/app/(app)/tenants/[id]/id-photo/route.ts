import { db } from "@/lib/db";
import { maybeThumb } from "@/lib/thumb";
import { requireCap } from "@/lib/auth";

/** A tenant's ID proof photo. Owner only: caretakers never see ID documents. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await requireCap("tenants.manage");
  const { id } = await params;
  const t = await db.tenant.findFirst({ where: { id, ownerId: owner.id }, select: { idPhoto: true, idPhotoMime: true } });
  if (!t?.idPhoto || !t.idPhotoMime) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, t.idPhoto, t.idPhotoMime);
  return new Response(img.data, {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}
