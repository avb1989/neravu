"use client";

import { useBackToClose } from "@/lib/use-back-close";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";

/** A link that shows the rent agreement in a popup (× at the top right). Only for reading: nothing is asked or accepted. */
export function AgreementView({ agreement }: { agreement: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const close = useCallback(() => setOpen(false), []);
  useBackToClose(open, close);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="tap text-sm font-semibold text-brand-700 underline" data-testid="agreement-view-open">
        {t("agrViewLink")}
      </button>
      {open && mounted &&
        createPortal(
          <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={(e) => e.target === e.currentTarget && close()}>
            <div role="dialog" aria-modal="true" aria-label={t("agrViewTitle")} className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" data-testid="agreement-view-popup">
              <div className="flex items-start justify-between gap-3 border-b border-line p-4">
                <h2 className="text-lg font-bold text-brand-900">{t("agrViewTitle")}</h2>
                <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-canvas text-xl leading-none text-muted" onClick={close} aria-label={t("close")} data-testid="agreement-view-close">
                  ×
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">{agreement}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
