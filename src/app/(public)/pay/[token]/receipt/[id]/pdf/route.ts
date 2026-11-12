import { db } from "@/lib/db";
import { receiptImageData, renderReceiptPdf } from "@/lib/receipt-image";

/** A tenant's own receipt as a PDF, from their private page. Only once the payment is reconciled (confirmed). */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const pay = await db.payment.findFirst({ where: { id: Number(id) || -1, amount: { gt: 0 }, reconciledAt: { not: null }, tenant: { payToken: token } }, select: { id: true } });
  if (!pay) return new Response("Not found", { status: 404 });
  const d = await receiptImageData(pay.id);
  if (!d) return new Response("Not found", { status: 404 });
  const pdf = await renderReceiptPdf(d);
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${d.no}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
