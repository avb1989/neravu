import { db } from "@/lib/db";

/** The tenant's own payment screenshot. The secret link in the address is the key, and the payment must be that tenant's. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const n = Number(id);
  if (!/^[a-f0-9]{32}$/.test(token) || !Number.isInteger(n)) return new Response("Not found", { status: 404 });
  const proof = await db.paymentProof.findFirst({ where: { paymentId: n, tenant: { payToken: token } }, select: { mime: true, data: true } });
  if (!proof) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(proof.data), { headers: { "content-type": proof.mime, "cache-control": "private, max-age=3600", "x-robots-tag": "noindex" } });
}
