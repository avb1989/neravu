import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";

/** The bill, invoice or renewal notice kept with a bill (a picture or a PDF), for the people who look after the bills. */
export async function GET(_: Request, { params }: { params: Promise<{ docId: string }> }) {
  const owner = await requireCap("expenses.manage");
  const { docId } = await params;
  const d = await db.billDoc.findFirst({ where: { id: docId, ownerId: owner.id }, select: { mime: true, data: true, name: true } });
  if (!d) return new Response("Not found", { status: 404 });
  const ext = d.mime === "application/pdf" ? "pdf" : "jpg";
  return new Response(new Uint8Array(d.data), {
    headers: { "Content-Type": d.mime, "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="bill.${ext}"`, "X-Content-Type-Options": "nosniff" },
  });
}
