"use client";

import Link from "next/link";
import { DropZone } from "@/components/drop-zone";
import { startTransition, useActionState, useState, useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import { rupees } from "@/lib/format";
import type { MsgKey } from "@/lib/i18n/messages";
import { runBankCheck, sendCheckedReceipts, type BankCheckState } from "@/app/actions/bank-check";

const OK = new Set(["MATCHED", "MORE"]);
const BAD = new Set(["MISSING", "SHORT"]);

/** The bank check as a page: how many payments wait, three steps (download, add, check), the result in words, and receipts that did not go. */
export function BankCheckPanel({
  waiting,
  pickProps,
  from,
  to,
  fromText,
  toText,
  datesAuto,
  lastLine,
  pending,
}: {
  waiting: number;
  /** When properties pay into different accounts: each property with how many payments wait, to tick the ones this statement is for. Null when there is one account. */
  pickProps: { id: string; name: string; waiting: number }[] | null;
  from: string;
  to: string;
  fromText: string;
  toText: string;
  datesAuto: boolean;
  lastLine: string | null;
  pending: number;
}) {
  const t = useT();
  const [state, dispatch, busy] = useActionState<BankCheckState, FormData>(runBankCheck, undefined);
  const [file, setFile] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(() => new Set((pickProps ?? []).map((p) => p.id)));
  const [sure, setSure] = useState(false);
  // With a tick list, the button counts only the payments of the ticked properties.
  const waitingNow = pickProps ? pickProps.filter((p) => picked.has(p.id)).reduce((n, p) => n + p.waiting, 0) : waiting;
  const [showDates, setShowDates] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [sending, start] = useTransition();
  const rows = state?.rows ?? [];
  const okRows = rows.filter((r) => OK.has(r.status));
  const badRows = rows.filter((r) => BAD.has(r.status));
  const otherRows = rows.filter((r) => !OK.has(r.status) && !BAD.has(r.status));
  const showResult = !!state?.rows && !hidden;
  const tile = "rounded-xl px-2 py-3 text-center";

  return (
    <div className="space-y-4" data-testid="bank-check">
      <div className="card p-4">
        <p className="text-lg font-bold text-brand-900" data-testid="bank-head">{waiting > 0 ? t("bkHeadWait", { n: waiting }) : t("bkHeadNone")}</p>
        <p className="mt-1 text-sm text-muted">{lastLine ?? t("bcNever")}</p>
      </div>

      {showResult ? (
        <div className="space-y-3" data-testid="bank-result">
          <div className="card p-4">
            <p className="mb-3 text-base font-bold text-brand-900" data-testid="bank-checked">{t("bkResultHead", { n: state?.checked ?? 0 })}</p>
            <div className="grid grid-cols-3 gap-2">
              <div className={`${tile} bg-brand-50 text-brand-700`} data-testid="tile-ok"><b className="block text-2xl">{okRows.length}</b><span className="text-xs font-semibold">{t("bkTileOk")}</span></div>
              <div className={`${tile} ${badRows.length ? "bg-red-50 text-red-700" : "bg-canvas text-muted"}`} data-testid="tile-bad"><b className="block text-2xl">{badRows.length}</b><span className="text-xs font-semibold">{t("bkTileBad")}</span></div>
              <div className={`${tile} ${(state?.outside ?? 0) ? "bg-marigold-100 text-marigold-700" : "bg-canvas text-muted"}`} data-testid="tile-out"><b className="block text-2xl">{state?.outside ?? 0}</b><span className="text-xs font-semibold">{t("bkTileOut")}</span></div>
            </div>
          </div>
          <div className="card p-4">
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{t("bkWhat")}</p>
            <ul className="space-y-2 text-sm">
              {okRows.length > 0 && <li className="flex gap-2" data-testid="line-ok"><span aria-hidden>✓</span><span>{t("bkOkLine", { n: okRows.length, r: state?.receipts ?? 0 })}</span></li>}
              {badRows.map((r) => (
                <li key={r.id} className="flex gap-2" data-testid="line-bad"><span aria-hidden className="text-red-700">✗</span><span>{t("bkBadLine", { name: r.tenant, amt: r.exact, back: r.added ? rupees(r.added) : "₹0" })}</span></li>
              ))}
              {(state?.outside ?? 0) > 0 && <li className="flex gap-2" data-testid="line-out"><span aria-hidden>○</span><span>{state?.note ?? t("bkOutsideLine", { n: state?.outside ?? 0 })}</span></li>}
              {rows.length === 0 && <li>{t("bcAllMatched", { n: "0" })}</li>}
            </ul>
          </div>
          {[...badRows, ...otherRows].length > 0 && (
            <ul className="space-y-2" data-testid="bank-bad-cards">
              {[...badRows, ...otherRows].map((r) => (
                <li key={r.id} className="card p-3">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/tenants/${r.tenantId}`} className="font-semibold text-brand-900 hover:underline">{r.tenant}</Link>
                    <span className="shrink-0 font-bold">{r.exact}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{t(`bcStatus_${r.status}` as MsgKey)}</p>
                  <p className="font-mono text-xs text-muted">{r.utr ?? "-"}{r.bank ? ` → ${r.bank}` : ""}</p>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn-primary w-full" onClick={() => { setHidden(true); setFile(null); }} data-testid="bank-done">{t("bkDone")}</button>
        </div>
      ) : (
        <div className="card space-y-5 p-4">
          <form
            id="bank-form"
            className="space-y-5"
            onSubmit={(e) => {
              // Sent from here, not as a form action: a form action empties the form afterwards, and the file (and password) must stay for a second try.
              e.preventDefault();
              if (!window.confirm(t("waConfirmBank"))) return;
              setHidden(false);
              const data = new FormData(e.currentTarget);
              startTransition(() => dispatch(data));
            }}
          >
            {pickProps && <input type="hidden" name="picker" value="1" />}
            {pickProps && [...picked].map((id) => <input key={id} type="hidden" name="propertyIds" value={id} />)}
            <input type="hidden" name="from" value={from} />
            <input type="hidden" name="to" value={to} />
            {pickProps && (
              <div className="rounded-xl bg-canvas p-3" data-testid="bank-pick">
                <p className="font-bold text-brand-900">{t("bkPickTitle")}</p>
                <p className="mb-2 text-sm text-muted">{t("bkPickHint")}</p>
                <div className="space-y-1">
                  {pickProps.map((p) => (
                    <label key={p.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={picked.has(p.id)}
                        onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n; })}
                        data-testid={`bank-pick-${p.id}`}
                      />
                      <span className="font-semibold text-brand-900">{p.name}</span>
                      <span className="text-xs text-muted">{t("bkPickWaiting", { n: p.waiting })}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="flex gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">1</span>
              <div className="min-w-0">
                <p className="font-bold text-brand-900">{t("bkStep1T")}</p>
                <p className="text-sm text-muted" data-testid="bank-step1">{waiting > 0 && datesAuto ? t("bkStep1", { from: fromText, to: toText }) : t("bkStep1None")}</p>
                <button type="button" className="tap mt-1 block text-left text-sm font-semibold text-brand-700 underline" onClick={() => setShowDates((v) => !v)} data-testid="bank-change-dates">
                  {fromText} – {toText} · {t("bkChangeDates")}
                </button>
                {showDates && (
                  <div className="mt-2 flex flex-wrap gap-3" data-testid="bank-dates">
                    <label className="text-sm"><span className="mb-1 block text-xs text-muted">{t("bcFrom")}</span><input type="date" defaultValue={from} className="input" onChange={(e) => ((e.currentTarget.form?.elements.namedItem("from") as HTMLInputElement).value = e.target.value)} /></label>
                    <label className="text-sm"><span className="mb-1 block text-xs text-muted">{t("bcTo")}</span><input type="date" defaultValue={to} className="input" onChange={(e) => ((e.currentTarget.form?.elements.namedItem("to") as HTMLInputElement).value = e.target.value)} /></label>
                  </div>
                )}
              </div>
            </div>
            <div className="flex gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">2</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-brand-900">{t("bkStep2T")}</p>
                <DropZone kind="label" compact testid="bank-drop" className="mt-2" title={file ? undefined : t("bkChoose")} hint={file ? undefined : t("bkTypes")}>
                  <input
                    type="file"
                    name="statement"
                    className="sr-only"
                    accept=".csv,.xlsx,.xls,.pdf,text/csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={(e) => setFile(e.target.files?.[0]?.name ?? null)}
                    data-testid="bank-file"
                  />
                  {file ? <span className="mt-1.5 max-w-full truncate text-[15px] font-bold text-[#183b68]" data-testid="bank-file-name">📄 {file}</span> : null}
                </DropZone>
                {state?.needsPassword && (
                  <label className="mt-3 block" data-testid="bank-password-box">
                    <span className="label">{t("bkPassword")}</span>
                    <input type="password" name="pdfPassword" className="input" autoComplete="off" autoCapitalize="off" spellCheck={false} data-testid="bank-password" />
                    <span className="mt-1 block text-xs text-muted">{t("bkPasswordHint")}</span>
                  </label>
                )}
              </div>
            </div>
            <div className="flex gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">3</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-brand-900">{t("bkStep3T")}</p>
                <p className="text-sm text-muted">{t("bkStep3")}</p>
                <button className="btn-primary mt-3 w-full" disabled={busy || !file} data-testid="bank-run">
                  {busy ? t("saving") : waitingNow > 0 ? t("bkRunBtn", { n: waitingNow }) : t("bkRunBtnAny")}
                </button>
              </div>
            </div>
          </form>
          {state?.warn && (
            <div className="space-y-2 rounded-lg bg-marigold-100 px-3 py-3 text-sm text-marigold-700" data-testid="bank-warn">
              <p className="font-semibold">{state.warn}</p>
              <label className="flex items-start gap-2">
                <input type="checkbox" name="confirmWrong" value="yes" form="bank-form" className="mt-0.5 h-5 w-5" checked={sure} onChange={(e) => setSure(e.target.checked)} data-testid="bank-sure" />
                <span>{t("bcConfirmRight")}</span>
              </label>
            </div>
          )}
          {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="bank-error">{state.error}</p>}
        </div>
      )}

      {pending > 0 && (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="font-bold text-brand-900">{t("bkReceiptsTitle")}</p>
            <p className="text-xs text-muted">{t("bcSendReceiptsNote")}</p>
          </div>
          <button className="btn-primary" disabled={sending} data-testid="send-receipts" onClick={() => start(async () => setMsg(await sendCheckedReceipts()))}>
            {t("bcSendReceipts", { n: String(pending) })}
          </button>
        </div>
      )}
      {msg?.ok && <p className="text-sm font-semibold text-brand-700" data-testid="receipts-ok">{msg.ok}</p>}
      {msg?.error && <p className="text-sm font-semibold text-red-700" data-testid="receipts-err">{msg.error}</p>}
    </div>
  );
}
