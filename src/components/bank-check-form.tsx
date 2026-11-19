"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { rupees } from "@/lib/format";
import type { MsgKey } from "@/lib/i18n";
import { runBankCheck, sendCheckedReceipts, type BankCheckState } from "@/app/actions/bank-check";
import { WhatsAppIcon } from "@/components/icons";
import { WaNote } from "@/components/wa-note";

/** Upload the bank statement, see what agrees and what does not (and who owes it back), and send receipts for what the bank confirmed. */
export function BankCheckForm({ from, to, pending, auto = false }: { from: string; to: string; pending: number; auto?: boolean }) {
  const t = useT();
  const [state, dispatch, busy] = useActionState<BankCheckState, FormData>(runBankCheck, undefined);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [sending, start] = useTransition();
  const bad = state?.rows?.filter((r) => r.status !== "MATCHED") ?? [];

  return (
    <div className="space-y-3" data-testid="bank-check">
      <p className="text-sm text-muted">{t("bcUploadHelp")}</p>
      <WaNote testid="bank-wa-note">{t("waNoteBank")}</WaNote>
      {auto && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800" data-testid="bank-range-hint">{t("bcRangeAuto")}</p>}
      <form action={dispatch} className="flex flex-wrap items-end gap-3" onSubmit={(e) => { if (!window.confirm(t("waConfirmBank"))) e.preventDefault(); }}>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted">{t("bcFrom")}</span>
          <input type="date" name="from" defaultValue={from} className="input" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted">{t("bcTo")}</span>
          <input type="date" name="to" defaultValue={to} className="input" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-xs text-muted">{t("bcFile")}</span>
          <input type="file" name="statement" accept=".csv,.xlsx,.xls,.pdf,text/csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="input" required />
        </label>
        <button className="btn-primary" disabled={busy} data-testid="bank-run">{t("bcRun")}</button>
      </form>
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="bank-error">{state.error}</p>}
      {state?.rows && state.rows.length > 0 && (state.told !== undefined) && <p className="rounded-lg bg-[#e6f6f2] px-3 py-2 text-sm font-semibold text-[#0b5d52]" data-testid="bank-told">{t("bcToldLine", { told: String(state.told ?? 0), receipts: String(state.receipts ?? 0) })}</p>}
      {state?.note && <p className="rounded-lg bg-marigold-50 px-3 py-2 text-sm font-semibold text-marigold-900" data-testid="bank-outside">{state.note}</p>}
      {state?.rows && state.rows.length > 0 && (
        <div className="space-y-3" data-testid="bank-result">
          {bad.length === 0 ? (
            <p className="rounded-lg bg-brand-50 px-3 py-2 font-semibold text-brand-900" data-testid="bank-all-matched">{t("bcAllMatched", { n: String(state.checked ?? 0) })}</p>
          ) : (
            <>
              <p className="rounded-lg bg-marigold-50 px-3 py-2 font-semibold text-marigold-900" data-testid="bank-discrepancies">
                {t("bcDiscrepancies", { n: String(bad.length), total: String(state.checked ?? 0), amt: rupees(state.added ?? 0) })}
              </p>
              <ul className="space-y-2 md:hidden" data-testid="bank-bad-cards">
                {bad.map((r) => (
                  <li key={r.id} className="rounded-xl border border-line p-3">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/tenants/${r.tenantId}`} className="font-semibold text-brand-900 hover:underline">{r.tenant}</Link>
                      <span className="shrink-0 text-sm font-semibold text-red-700">{r.added ? rupees(r.added) : "-"}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted">{t(`bcStatus_${r.status}` as MsgKey)}</p>
                    <p className="font-mono text-xs text-muted">{r.utr ?? "-"} · {r.exact}{r.bank ? ` → ${r.bank}` : ""}</p>
                  </li>
                ))}
              </ul>
              <div className="hidden md:block">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t("bcColTenant")}</th>
                      <th>{t("bcColUtr")}</th>
                      <th className="text-right">{t("bcColExact")}</th>
                      <th className="text-right">{t("bcColBank")}</th>
                      <th>{t("bcColStatus")}</th>
                      <th className="text-right">{t("bcColAdded")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bad.map((r) => (
                      <tr key={r.id} data-testid="bank-bad-row">
                        <td><Link href={`/tenants/${r.tenantId}`} className="font-medium hover:underline">{r.tenant}</Link></td>
                        <td className="font-mono text-xs">{r.utr ?? "-"}</td>
                        <td className="text-right">{r.exact}</td>
                        <td className="text-right">{r.bank ?? "-"}</td>
                        <td>{t(`bcStatus_${r.status}` as MsgKey)}</td>
                        <td className="text-right font-semibold">{r.added ? rupees(r.added) : "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
        <button className="btn-wa" disabled={sending || pending === 0} data-testid="send-receipts" onClick={() => start(async () => setMsg(await sendCheckedReceipts()))}>
          <WhatsAppIcon className="h-4 w-4" /> {t("bcSendReceipts", { n: String(pending) })}
        </button>
        <p className="text-xs text-muted">{t("bcSendReceiptsNote")}</p>
      </div>
      {msg?.ok && <p className="text-sm font-semibold text-brand-700" data-testid="receipts-ok">{msg.ok}</p>}
      {msg?.error && <p className="text-sm font-semibold text-red-700" data-testid="receipts-err">{msg.error}</p>}
    </div>
  );
}
