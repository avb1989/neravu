import { db } from "@/lib/db";

/** The voice note on a shared repair. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const c = await db.complaint.findUnique({ where: { shareToken: token }, select: { audio: true, audioMime: true } });
  if (!c?.audio || !c.audioMime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(c.audio), { headers: { "Content-Type": c.audioMime, "Content-Length": String(c.audio.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
