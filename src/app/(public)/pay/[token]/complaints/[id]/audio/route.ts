import { db } from "@/lib/db";
import { notFound } from "next/navigation";
import { audioResponse } from "@/lib/audio-response";

/** Private tenant audio evidence, authorized by the tenant's unguessable My PG token. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const tenant = await db.tenant.findUnique({ where: { payToken: token }, select: { id: true } });
  if (!tenant) notFound();
  const c = await db.complaint.findFirst({ where: { id, tenantId: tenant.id }, select: { audio: true, audioMime: true } });
  if (!c?.audio || !c.audioMime) return new Response("Not found", { status: 404 });
  return audioResponse(req, c.audio, c.audioMime);
}
