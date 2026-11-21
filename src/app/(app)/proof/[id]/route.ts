import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { maybeThumb } from "@/lib/thumb";

/** The payment screenshot a tenant sent on WhatsApp. Owner and caretakers of that PG only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { owner } = await requireActor();
  const { id } = await params;
  const p = await db.paymentProof.findFirst({ where: { id, ownerId: owner.id }, select: { mime: true, data: true } });
  if (!p) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, p.data, p.mime);
  return new Response(img.data, { headers: { "content-type": img.mime, "cache-control": "private, max-age=3600" } });
}
