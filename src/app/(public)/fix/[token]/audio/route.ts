import { db } from "@/lib/db";
import { notFound } from "next/navigation";

/** Audio evidence shared with the external fixer through the ticket's private access token. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{48}$/.test(token)) notFound();
  const ticket = await db.complaint.findFirst({
    where: { fixerAccessToken: token },
    select: { audio: true, audioMime: true },
  });
  if (!ticket?.audio || !ticket.audioMime) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(ticket.audio), {
    headers: {
      "Content-Type": ticket.audioMime,
      "Content-Length": String(ticket.audio.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
