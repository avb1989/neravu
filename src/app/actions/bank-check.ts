"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { today, parseDateInput } from "@/lib/dates";
import { str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import { compareWithStatement, statementCoverage, statementCovers, type CheckStatus } from "@/lib/bank-statement";
import { readStatementFile, StatementReadError } from "@/lib/bank-file";
import { fmtAmount } from "@/lib/payamount";
import { fmtDate, rupees, rupeesExact } from "@/lib/format";
import { tellTenant } from "@/lib/tell-tenant";
import { reconciledNow } from "@/lib/reconcile";
import { sendPaymentReceipt } from "@/lib/payment-receipt";
import { inFlow } from "@/lib/wa-flow-context";

export type BankRow = { id: number; tenant: string; tenantId: string; utr: string | null; exact: string; bank: string | null; status: CheckStatus; added: number };
export type BankCheckState = { error?: string; /** The statement looks like it belongs to other properties: nothing was done, and the owner is asked to confirm. */ warn?: string; /** The PDF has a password: the page shows a box for it. */ needsPassword?: boolean; note?: string; told?: number; receipts?: number; at?: number; checked?: number; matched?: number; added?: number; outside?: number; rows?: BankRow[] } | undefined;

const MAX_BYTES = 8_000_000;

/**
 * Compare the owner's UPI payments with a bank statement (CSV) by UTR and exact amount. A payment that is not in the statement,
 * or that the bank received less for, puts that much back on the tenant's dues (and so on the total dues) at once.
 */
export async function runBankCheck(_: BankCheckState, fd: FormData): Promise<BankCheckState> {
  const owner = await requireCap("finance.edit");
  const { t } = await getT();
  const file = fd.get("statement");
  if (!(file instanceof File) || file.size === 0) return { error: t("bcErrFile") };
  if (file.size > MAX_BYTES) return { error: t("bcErrBig") };
  let st;
  // The password is used once to open this file and is not kept anywhere.
  const password = str(fd, "pdfPassword").slice(0, 100) || undefined;
  try {
    st = (await readStatementFile(Buffer.from(await file.arrayBuffer()), { password })).statement;
  } catch (e) {
    if (e instanceof StatementReadError) {
      if (e.code === "password") return { error: t("bcErrPassword"), needsPassword: true };
      if (e.code === "wrong-password") return { error: t("bcErrPasswordWrong"), needsPassword: true };
      if (e.code === "scanned") return { error: t("bcErrScanned") };
      return { error: t("bcErrExcelPassword") };
    }
    console.error("Bank statement could not be read:", (e as Error).message);
    return { error: t("bcErrFormat") };
  }
  if (st.rows.length === 0) return { error: t("bcErrEmpty") };
  // A statement we opened but could find no payment reference in was not read properly (the columns came out in pieces, say). Judging payments
  // against it would call every payment missing and tell every tenant, so stop here.
  if (!st.rows.some((r) => /\d{10,}/.test(r.text.replace(/[\s\-]/g, "")))) return { error: t("bcErrNoRefs") };

  const from = parseDateInput(str(fd, "from")) ?? new Date(0);
  const to = parseDateInput(str(fd, "to")) ?? today();
  // When properties pay into different accounts, the owner says which properties this statement is for: only their payments are checked.
  // The rest stay waiting. (The list is shown only when some property has its own UPI ID.)
  let pgIds: string[] | null = null;
  let pgNames = "";
  if (str(fd, "picker") === "1") {
    const asked = fd.getAll("propertyIds").map(String);
    const mine = await db.property.findMany({ where: { ownerId: owner.id, id: { in: asked } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    if (mine.length === 0) return { error: t("bkPickNone") };
    pgIds = mine.map((p) => p.id);
    pgNames = mine.map((p) => p.name).join(", ");
  }
  const payments = await db.payment.findMany({
    where: {
      tenant: { ownerId: owner.id, ...(pgIds ? { propertyId: { in: pgIds } } : {}) },
      method: "UPI",
      amount: { gt: 0 },
      paidOn: { gte: from, lte: to },
      // Payments that came through a gateway (Razorpay) settle in bulk and are not listed one by one in the statement.
      AND: [{ OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] }, { OR: [{ bankStatus: null }, { bankStatus: "AMOUNT_UNREAD" }, { bankStatus: "NO_UTR" }] }],
    },
    include: { tenant: { select: { id: true, name: true } } },
    orderBy: [{ paidOn: "asc" }, { id: "asc" }],
  });
  if (payments.length === 0) return { error: t("bcErrNone") };

  const cov = statementCoverage(st);
  const allResults = compareWithStatement(
    payments.map((p) => ({ id: p.id, utr: p.reference ? p.reference.replace(/\s/g, "") : null, exactPaise: p.amount * 100 + p.roundingPaise, creditedRupees: p.amount })),
    st,
  );
  const byId = new Map(payments.map((p) => [p.id, p]));
  // A payment the statement cannot speak for (its day is not in the statement) is not judged: it stays waiting, nothing is added to
  // the tenant's dues and the tenant is not told. The person who downloaded the statement chose the wrong dates, not the tenant.
  const outside = allResults.filter((r) => r.status === "MISSING" && !statementCovers(cov, byId.get(r.id)!.paidOn));
  const outsideIds = new Set(outside.map((r) => r.id));
  const results = allResults.filter((r) => !outsideIds.has(r.id));
  // A statement from another account makes every payment look missing, and the tenants would be told. When most of what was judged is not in
  // the statement, stop before anything is changed or sent, and ask the owner to confirm it is the right statement.
  const found = results.filter((r) => r.status === "MATCHED" || r.status === "MORE").length;
  if (str(fd, "confirmWrong") !== "yes" && results.length >= 3 && found * 4 < results.length) {
    return { warn: t("bcWrongStatement", { n: String(results.length), found: String(found), pgs: pgNames || t("bcAllPgs") }) };
  }
  const now = new Date();
  const day = today();
  // The run is saved first, so every payment it judges can point at it; its counts are filled in at the end.
  const run = await db.bankCheckRun.create({ data: { ownerId: owner.id, periodFrom: from, periodTo: to, fileName: file.name.slice(0, 120), checked: 0, matched: 0, addedRupees: 0, outside: outside.length } });
  const rows: BankRow[] = [];
  let added = 0;
  for (const r of results) {
    const p = byId.get(r.id)!;
    await db.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: p.id }, data: { bankStatus: r.status, bankAmountPaise: r.bankPaise, bankCheckedAt: now, bankRunId: run.id, ...((r.status === "MATCHED" || r.status === "MORE") && !p.reconciledAt ? reconciledNow("bank check") : {}) } });
      if (r.addRupees > 0) {
        const why = r.status === "MISSING" ? t("bcChargeMissing", { id: String(p.id), utr: p.reference ?? "" }) : t("bcChargeShort", { id: String(p.id), utr: p.reference ?? "", bank: fmtAmount(r.bankPaise ?? 0) });
        await tx.charge.create({ data: { tenantId: p.tenantId, type: "OTHER", description: why.slice(0, 200), amount: r.addRupees, dueDate: day } });
      }
    });
    added += r.addRupees;
    rows.push({ id: p.id, tenant: p.tenant.name, tenantId: p.tenantId, utr: p.reference, exact: rupeesExact(p.amount * 100 + p.roundingPaise), bank: r.bankPaise === null ? null : rupeesExact(r.bankPaise), status: r.status, added: r.addRupees });
  }
  // Money that did not reach the bank is due again: tell each tenant, with what was not found and what is due now.
  let told = 0;
  for (const r of rows) {
    if (r.added <= 0) continue;
    const p = byId.get(r.id)!;
    if (await inFlow("not-found", () =>
      tellTenant(owner.id, p.tenantId, (tt, c) =>
        tt(r.status === "MISSING" ? "ttMissing" : "ttShort", { amt: rupees(p.amount), utr: p.reference ?? "-", date: fmtDate(p.paidOn), pg: c.pg, bank: r.bank ?? "", due: rupees(r.added), url: c.url, phone: c.phone }),
      ),
    )) told++;
  }
  // Confirmed by this check: the receipts go now. The "Send receipts" button stays for any that could not be sent.
  let receipts = 0;
  for (const r of results) {
    const p = byId.get(r.id)!;
    if ((r.status === "MATCHED" || r.status === "MORE") && !p.reconciledAt) {
      const sent = await sendPaymentReceipt(p.id).catch(() => null);
      if (sent?.ok) receipts++;
    }
  }
  const matched = rows.filter((r) => r.status === "MATCHED").length;
  let note: string | undefined;
  if (outside.length) {
    const latest = outside.reduce((a, r) => (byId.get(r.id)!.paidOn > a ? byId.get(r.id)!.paidOn : a), byId.get(outside[0].id)!.paidOn);
    note = cov
      ? t("bcOutside", { n: String(outside.length), from: fmtDate(cov.first), to: fmtDate(cov.last), latest: fmtDate(new Date(latest.getTime() + 86_400_000)) })
      : t("bcNoDates", { n: String(outside.length) });
  }
  await db.bankCheckRun.update({ where: { id: run.id }, data: { checked: rows.length, matched, addedRupees: added } });
  revalidatePath("/", "layout");
  return { at: Date.now(), checked: rows.length, matched, added, outside: outside.length, rows, note, told, receipts };
}

/** After a check: send the WhatsApp receipt (picture with a text caption) to every tenant whose payment the bank confirmed. */
export async function sendCheckedReceipts(): Promise<{ ok?: string; error?: string }> {
  const owner = await requireCap("finance.edit");
  const { t } = await getT();
  const todo = await db.payment.findMany({
    where: { tenant: { ownerId: owner.id }, amount: { gt: 0 }, reconciledAt: { not: null }, receiptAt: null },
    select: { id: true },
    orderBy: { id: "asc" },
    take: 100,
  });
  if (todo.length === 0) return { error: t("bcNoReceipts") };
  let sent = 0;
  let failed = 0;
  for (const p of todo) {
    const r = await sendPaymentReceipt(p.id, { force: true });
    if (r?.ok) sent++;
    else failed++;
  }
  revalidatePath("/", "layout");
  if (sent === 0) return { error: t("bcReceiptsFailed", { n: String(failed) }) };
  return { ok: t("bcReceiptsSent", { n: String(sent), f: String(failed) }) };
}
