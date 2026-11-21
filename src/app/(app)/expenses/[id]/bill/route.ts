import { db } from "@/lib/db";
import { maybeThumb } from "@/lib/thumb";
import { requireActor } from "@/lib/auth";

/** The bill photo behind an expense. The owner sees all; a caretaker only the bills they added. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner, role, staff } = await requireActor();
  const r = await db.expenseReceipt.findFirst({
    where: { expenseId: id, expense: { ownerId: owner.id, ...(role === "OWNER" ? {} : { addedByStaffId: staff?.id ?? "-" }) } },
    select: { data: true, mime: true },
  });
  if (!r) return new Response("Not found", { status: 404 });
  const img = await maybeThumb(req, r.data, r.mime);
  return new Response(img.data, {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
