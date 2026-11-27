import { requireAdmin } from "@/lib/admin-auth";
import { billingReceiptData } from "@/lib/billing-receipt";
import { renderReceiptPdf } from "@/lib/receipt-image";

/** Any owner's Neravu receipt, as a PDF, for the admin. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const d = await billingReceiptData(id);
  if (!d) return new Response("Not found", { status: 404 });
  const pdf = await renderReceiptPdf(d);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${d.no}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
