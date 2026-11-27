import "server-only";
import { db } from "./db";
import { ownerCode } from "./ids";
import { fmtDate, methodText, rupees } from "./format";
import { asLang, makeT } from "./i18n";
import { receiptRef } from "./billing-rules";
import { renderReceiptPdf, type Data } from "./receipt-image";
import { emailEnabled, sendEmail } from "./email";
import { renderEmail } from "./email-layout";

// The picture is in English (the image renderer cannot join Kannada / Telugu letters); the email text is in the owner's language.
const en = makeT("en");

/** What goes on an owner's receipt for a Neravu payment. null unless the invoice is paid (and, with ownerId, is that owner's). */
export async function billingReceiptData(invoiceId: string, ownerId?: string): Promise<Data | null> {
  const i = await db.billingInvoice.findFirst({
    where: { id: invoiceId, status: "PAID", receiptNo: { not: null }, ...(ownerId ? { ownerId } : {}) },
    include: { owner: { select: { name: true, ownerNo: true, phone: true, businessName: true } } },
  });
  if (!i || i.receiptNo === null || !i.paidAt) return null;
  const rows: [string, string][] = [
    [en("receivedFrom"), i.owner.businessName ? `${i.owner.name}, ${i.owner.businessName}` : i.owner.name],
    ["Owner ID", ownerCode(i.owner.ownerNo)],
  ];
  if (i.owner.phone) rows.push([en("mobile"), i.owner.phone]);
  rows.push([en("date"), fmtDate(i.paidAt, "en")], [en("mode"), methodText(en, i.method ?? "OTHER")]);
  rows.push(["For", `Neravu, ${i.pgCount} PG × ${i.months} month${i.months > 1 ? "s" : ""} at ₹${i.pricePerPg.toLocaleString("en-IN")}`]);
  if (i.coverFrom && i.coverTo) rows.push(["Covers", `${fmtDate(i.coverFrom, "en")} to ${fmtDate(i.coverTo, "en")}`]);
  if (i.paymentId) rows.push([en("reference"), i.paymentId]);
  // Only shown when set in Vercel: Neravu's registered name and tax number.
  const gst = process.env.NERAVU_GSTIN?.trim();
  if (gst) rows.push(["GSTIN", gst]);
  return {
    label: "PAYMENT RECEIPT",
    no: receiptRef(i.receiptNo),
    pg: process.env.NERAVU_LEGAL_NAME?.trim() || "Neravu",
    address: process.env.NERAVU_ADDRESS?.trim() || null,
    amount: rupees(i.amount),
    rows,
    balance: { text: i.coverTo ? `Covered until ${fmtDate(i.coverTo, "en")}` : "Paid", due: false },
    issuedBy: "Issued by Neravu. Thank you.",
  };
}

/** Email the owner their receipt (PDF attached) right after a payment. Never throws; false if there is no email or it did not go. */
export async function emailBillingReceipt(invoiceId: string): Promise<boolean> {
  try {
    if (!emailEnabled()) return false;
    const i = await db.billingInvoice.findUnique({ where: { id: invoiceId }, include: { owner: { select: { email: true, language: true, name: true } } } });
    if (!i?.owner.email || i.receiptNo === null) return false;
    const d = await billingReceiptData(invoiceId);
    if (!d) return false;
    const t = makeT(asLang(i.owner.language));
    const mail = renderEmail({
      pg: "Neravu",
      lead: t("billReceiptLead", { amt: rupees(i.amount) }),
      facts: [[t("billReceiptNo"), d.no], [t("billReceiptCovers"), d.rows.find(([k]) => k === "Covers")?.[1] ?? ""]],
      footer: t("billReceiptFoot"),
    });
    return await sendEmail({ to: i.owner.email, subject: t("billReceiptSubject", { no: d.no }), text: mail.text, html: mail.html, attachments: [{ filename: `${d.no}.pdf`, content: await renderReceiptPdf(d) }] });
  } catch (e) {
    console.error(`Billing receipt email ${invoiceId} failed:`, (e as Error).message);
    return false;
  }
}
