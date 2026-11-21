"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

export type RunView = {
  id: string;
  on: string;
  from: string;
  to: string;
  fileName: string;
  matched: number;
  notFound: number;
  outside: number;
  backText: string | null;
  /** The payments this check judged. Empty for checks run before they were recorded one by one. */
  payments: { id: number; tenantId: string; tenant: string; amountText: string; utr: string | null; state: "ok" | "bad" | "wait" }[];
  recorded: boolean;
};

/** Every bank check ever run, newest first. Tap one to see the payments it judged. */
export function BankRunHistory({ runs }: { runs: RunView[] }) {
  const t = useT();
  const [open, setOpen] = useState<string | null>(null);
  if (runs.length === 0) return <p className="card p-4 text-sm text-muted" data-testid="bank-history-empty">{t("bkHistEmpty")}</p>;
  const pill = (cls: string, text: string) => <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${cls}`}>{text}</span>;
  return (
    <ul className="space-y-2" data-testid="bank-history">
      {runs.map((r) => (
        <li key={r.id} className="card p-3.5" data-testid="bank-run-item">
          <button type="button" className="w-full text-left" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} data-testid="bank-run-open">
            <p className="font-bold text-brand-900">{t("bkRunLine", { on: r.on, from: r.from, to: r.to })}</p>
            <p className="truncate text-xs text-muted">{r.fileName}</p>
            <span className="mt-2 flex flex-wrap gap-1.5">
              {pill("bg-brand-50 text-brand-700", t("bkPillOk", { n: r.matched }))}
              {r.notFound > 0 && pill("bg-red-50 text-red-700", t("bkPillBad", { n: r.notFound }))}
              {r.backText && pill("bg-marigold-100 text-marigold-700", t("bkPillBack", { amt: r.backText }))}
              {r.outside > 0 && pill("bg-canvas text-muted", t("bkPillOut", { n: r.outside }))}
            </span>
          </button>
          {open === r.id && (
            <div className="mt-3 border-t border-line pt-3" data-testid="bank-run-detail">
              {r.payments.length === 0 ? (
                <p className="text-sm text-muted">{t("bkRunNone")}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {r.payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0">
                        <Link href={`/tenants/${p.tenantId}`} className="block truncate font-semibold text-brand-900 hover:underline">{p.tenant}</Link>
                        <span className="block truncate font-mono text-xs text-muted">{p.utr ?? "-"}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-semibold">{p.amountText}</span>
                        <span className={`block text-xs font-semibold ${p.state === "ok" ? "text-brand-700" : p.state === "bad" ? "text-red-700" : "text-marigold-700"}`}>
                          {p.state === "ok" ? t("ptStateConfirmed") : p.state === "bad" ? t("ptStateNotFound") : t("ptStateWaiting")}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
