import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { audioResponse } from "@/lib/audio-response";

/** Private audio evidence attached to a maintenance ticket. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { audio: true, audioMime: true } });
  if (!c?.audio || !c.audioMime) return new Response("Not found", { status: 404 });
  return audioResponse(req, c.audio, c.audioMime);
}
