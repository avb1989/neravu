import { db } from "@/lib/db";
import { audioResponse } from "@/lib/audio-response";

/** The voice note on a shared repair. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const c = await db.complaint.findUnique({ where: { shareToken: token }, select: { audio: true, audioMime: true } });
  if (!c?.audio || !c.audioMime) return new Response("Not found", { status: 404 });
  return audioResponse(req, c.audio, c.audioMime);
}
