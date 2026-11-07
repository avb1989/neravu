import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";

/** The screenshot or photo that proves a deposit refund was paid. Only people of that PG can see it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { owner } = await requireActor();
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("Not found", { status: 404 });
  const proof = await db.refundProof.findFirst({ where: { paymentId: n, payment: { tenant: { ownerId: owner.id } } }, select: { mime: true, data: true } });
  if (!proof) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(proof.data), { headers: { "content-type": proof.mime, "cache-control": "private, max-age=3600" } });
}
