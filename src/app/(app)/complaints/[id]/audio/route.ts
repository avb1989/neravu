import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";

/** Private audio evidence attached to a maintenance ticket. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const c = await db.complaint.findFirst({ where: { id, ownerId: owner.id }, select: { audio: true, audioMime: true } });
  if (!c?.audio || !c.audioMime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(c.audio), {
    headers: { "Content-Type": c.audioMime, "Content-Length": String(c.audio.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
