import { db } from "@/lib/db";
import { maybeThumb } from "@/lib/thumb";
import { requireActor } from "@/lib/auth";

/** A photo in the care log (work done, a bill, a tag). Owner and caretakers. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const p = await db.carePhoto.findFirst({ where: { id, ownerId: owner.id }, select: { data: true, mime: true } });
  if (!p) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, p.data, p.mime);
  return new Response(img.data, {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
