import { requireOwner } from "@/lib/auth";
import { billingReceiptData } from "@/lib/billing-receipt";
import { renderReceiptPdf } from "@/lib/receipt-image";

/** An owner's receipt for what they paid Neravu, as a PDF. Only that owner can open it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const d = await billingReceiptData(id, owner.id);
  if (!d) return new Response("Not found", { status: 404 });
  const pdf = await renderReceiptPdf(d);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${d.no}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
