import { db } from "@/lib/db";
import { receiptImageData, renderReceiptPng } from "@/lib/receipt-image";

/**
 * A tenant's own receipt picture, opened from their private page (the link is the key). Works without WhatsApp,
 * so a receipt never depends on Meta's templates. It opens only once the payment is reconciled (confirmed).
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const pay = await db.payment.findFirst({ where: { id: Number(id) || -1, amount: { gt: 0 }, reconciledAt: { not: null }, tenant: { payToken: token } }, select: { id: true } });
  if (!pay) return new Response("Not found", { status: 404 });
  const d = await receiptImageData(pay.id);
  if (!d) return new Response("Not found", { status: 404 });
  const png = await renderReceiptPng(d);
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="receipt-${d.no}.png"` },
  });
}
