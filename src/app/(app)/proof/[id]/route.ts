import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";

/** The payment screenshot a tenant sent on WhatsApp. Owner and caretakers of that PG only. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { owner } = await requireActor();
  const { id } = await params;
  const p = await db.paymentProof.findFirst({ where: { id, ownerId: owner.id }, select: { mime: true, data: true } });
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(p.data), { headers: { "content-type": p.mime, "cache-control": "private, max-age=3600" } });
}
