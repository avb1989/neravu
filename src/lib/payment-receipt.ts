import "server-only";
import { db } from "./db";
import { paymentRef } from "./ids";
import { summarizeLedger } from "./billing";
import { fmtDate, methodText, rupees } from "./format";
import { asLang, makeT, type Lang } from "./i18n";
import { today } from "./dates";
import { receiptImageData, renderReceiptPdf } from "./receipt-image";
import { emailEnabled } from "./email";
import { inFlow } from "./wa-flow-context";
import { notifyTenant, tenantUrl } from "./notify";

/** The receipt values: first name, amount, PG, "date · method · receipt no.", what is still pending. */
export async function receiptParams(paymentId: number, langOverride?: Lang) {
  const p = await db.payment.findUnique({
    where: { id: paymentId },
    include: {
      tenant: {
        select: {
          name: true,
          phone: true,
          language: true,
          property: { select: { name: true } },
          owner: { select: { businessName: true, language: true, autoReceipts: true } },
          charges: { select: { amount: true, dueDate: true } },
          payments: { select: { amount: true } },
        },
      },
    },
  });
  if (!p || p.amount <= 0) return null;
  const tn = p.tenant;
  const lang = langOverride ?? asLang(tn.language ?? tn.owner.language);
  const t = makeT(lang);
  const s = summarizeLedger(tn.charges, tn.payments, today());
  return {
    phone: tn.phone,
    lang,
    auto: tn.owner.autoReceipts,
    params: [
      tn.name.split(" ")[0],
      rupees(p.amount),
      tn.owner.businessName ?? tn.property.name,
      `${fmtDate(p.paidOn, lang)} · ${methodText(t, p.method)} · ${paymentRef(p.id)}`,
      s.outstanding > 0 ? t("rcptStillDue", { amt: rupees(s.outstanding) }) : t("rcptAllClear"),
    ],
  };
}

/** The receipt as a PDF file to attach, or null if it cannot be made (never throws). */
async function receiptPdfFile(paymentId: number): Promise<{ filename: string; content: Buffer } | null> {
  try {
    const d = await receiptImageData(paymentId);
    if (!d) return null;
    return { filename: `${d.no}.pdf`, content: await renderReceiptPdf(d) };
  } catch (e) {
    console.error(`Receipt PDF #${paymentId} failed:`, (e as Error).message);
    return null;
  }
}

/**
 * Give the tenant their receipt, if the owner keeps receipts on: an alert on their phone (if on), in My PG, and by email with the PDF.
 * Nothing goes on WhatsApp to tenants. The outcome is saved on the payment. Awaited by every caller: background work after the response is not reliable on Vercel.
 */
export async function sendPaymentReceipt(paymentId: number, opts: { force?: boolean } = {}): Promise<{ ok: boolean; status: string } | null> {
  return inFlow("receipt", async () => {
  // No receipt before the payment is reconciled (confirmed): the tenant is not told "received" for money nobody has checked.
  const gate = await db.payment.findUnique({ where: { id: paymentId }, select: { reconciledAt: true, tenantId: true, tenant: { select: { ownerId: true } } } });
  if (!gate?.reconciledAt) return null;
  let status = "SENT";
  try {
    const r0 = await receiptParams(paymentId);
    if (r0 && (r0.auto || opts.force)) {
      const [name, amt, pg, when, balance] = r0.params;
      // The receipt itself, as a PDF, goes with the email, so the tenant does not have to open anything. If it cannot be made the email still goes without it.
      const mailTo = emailEnabled() ? await db.tenant.findUnique({ where: { id: gate.tenantId }, select: { email: true } }) : null;
      const pdf = mailTo?.email ? await receiptPdfFile(paymentId) : null;
      const rt = makeT(r0.lang);
      await notifyTenant({ ownerId: gate.tenant.ownerId, tenantId: gate.tenantId, flow: "receipt", lang: r0.lang, body: rt("rcptWaText", { pg, amt, name, when, balance }),
        ...(pdf ? { attachments: [pdf], emailLead: `${rt("rcptWaText", { pg, amt, name, when, balance })}\n${rt("ntEmailPdf")}` } : {}), url: await tenantUrl(gate.tenant.ownerId, gate.tenantId, "receipts"),
        facts: [[makeT(r0.lang)("efAmount"), amt], [makeT(r0.lang)("efPaidOn"), when], [makeT(r0.lang)("efBalance"), balance]] });
    }
    else return null;
  } catch (e) {
    console.error(`Receipt alert #${paymentId} failed:`, (e as Error).message);
    status = "Could not send (unexpected error)";
  }
  await db.payment.update({ where: { id: paymentId }, data: { receiptStatus: status.slice(0, 300), receiptAt: new Date() } }).catch(() => {});
  return { ok: status === "SENT", status };
  });
}
