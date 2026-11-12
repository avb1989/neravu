import * as XLSX from "xlsx";
import { chargeRef, tenantCodeText } from "@/lib/ids";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { monthRange, periodKey, today } from "@/lib/dates";
import { fmtDate, methodText, rupees, rupeesExact } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { paymentRef } from "@/lib/ids";
import type { MsgKey } from "@/lib/i18n";

/** The month's payments as an Excel file, one column per fact, every value written exactly as the Payments screen shows it. */
export async function GET(req: Request) {
  const owner = await requireCap("finance.view");
  const { t, lang } = await getT();
  const q = new URL(req.url).searchParams.get("month") ?? "";
  const month = monthRange(q) ? q : periodKey(today());
  const range = monthRange(month)!;
  const rows = await db.payment.findMany({
    where: { tenant: { ownerId: owner.id }, paidOn: { gte: range.start, lt: range.end } },
    include: { charge: { select: { type: true, chargeNo: true } }, tenant: { select: { name: true, code: true, property: { select: { name: true } } } } },
    orderBy: [{ paidOn: "asc" }, { id: "asc" }],
  });
  const head = [t("payRefLabel"), t("bcColDate"), t("tenantIdLabel"), t("bcColTenant"), t("bcColProperty"), t("bcColFor"), t("colMethod"), t("bcColUtr"), t("bcColRounded"), t("bcColExact"), t("bcColDiff"), t("bcColBank"), t("bcColStatus"), t("bcColReceipt")];
  const body = rows.map((p) => {
    const exact = p.amount * 100 + p.roundingPaise;
    const diff = p.roundingPaise === 0 ? "-" : `${p.roundingPaise > 0 ? "+" : "-"}${rupeesExact(Math.abs(p.roundingPaise))}`;
    return [
      paymentRef(p.id),
      fmtDate(p.paidOn, lang),
      tenantCodeText(p.tenant.code),
      p.tenant.name,
      p.tenant.property.name,
      p.charge ? chargeRef(p.charge.type, p.charge.chargeNo) : p.forLabel ?? "-",
      methodText(t, p.method),
      p.reference ?? "-",
      rupees(p.amount),
      p.amount < 0 || !p.reference ? "-" : rupeesExact(exact),
      p.amount < 0 || !p.reference ? "-" : diff,
      p.bankAmountPaise === null ? "-" : rupeesExact(p.bankAmountPaise),
      p.bankStatus ? t(`bcStatus_${p.bankStatus}` as MsgKey) : p.method === "UPI" ? t("bcNotChecked") : "-",
      p.receiptStatus === "SENT" ? t("bcSent") : t("bcNotSent"),
    ];
  });
  const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
  ws["!cols"] = head.map((h, i) => ({ wch: Math.max(String(h).length, ...body.map((r) => String(r[i]).length)) + 2 }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, month);
  const out = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new Response(new Uint8Array(out), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="neravu-payments-${month}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
