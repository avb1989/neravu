import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { receiptImageData, renderReceiptPdf } from "@/lib/receipt-image";

/** The receipt as a PDF, for the owner and caretakers. Named after the payment reference (the file name can be changed when saving). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner } = await requireActor();
  const p = await db.payment.findFirst({ where: { id: Number(id) || -1, amount: { gt: 0 }, tenant: { ownerId: owner.id } }, select: { id: true } });
  if (!p) return new Response("Not found", { status: 404 });
  const d = await receiptImageData(p.id, owner.id);
  if (!d) return new Response("Not found", { status: 404 });
  const pdf = await renderReceiptPdf(d);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${d.no}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
