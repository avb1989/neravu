import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";

/** A photo in the care log (work done, a bill, a tag). Owner and caretakers. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const p = await db.carePhoto.findFirst({ where: { id, ownerId: owner.id }, select: { data: true, mime: true } });
  if (!p) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(p.data), {
    headers: { "Content-Type": p.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
