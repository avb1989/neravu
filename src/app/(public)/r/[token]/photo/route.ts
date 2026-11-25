import { db } from "@/lib/db";
import { downloadHeaders } from "@/lib/download-name";

/** The photo on a shared repair. The unguessable link is the key. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const c = await db.complaint.findUnique({ where: { shareToken: token }, select: { photo: true, photoMime: true } });
  if (!c?.photo || !c.photoMime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(c.photo), { headers: { "Content-Type": c.photoMime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", ...downloadHeaders(req, c.photoMime, "repair-photo") } });
}
