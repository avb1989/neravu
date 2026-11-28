"use client";

import { useBackToClose } from "@/lib/use-back-close";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ActionForm, type FormAction } from "@/components/action-form";
import { useT } from "@/lib/i18n/client";

/** The email field tells the form whether the email has been proven, and the Submit button waits for it. */
const JoinVerifyContext = createContext<(ok: boolean) => void>(() => undefined);
export const useJoinEmailVerified = () => useContext(JoinVerifyContext);

/**
 * The Join form with the rent agreement at the bottom: a link opens it in a popup (× at the top right). "I accept" works
 * only once it has been scrolled to the end, and the form can be sent only after accepting. The server checks again.
 */
export function JoinForm({ action, submitLabel, agreement, children }: { action: FormAction; submitLabel: string; agreement: ReactNode; children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [emailOk, setEmailOk] = useState(false);
  const [atEnd, setAtEnd] = useState(false);
  const [mounted, setMounted] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setMounted(true), []);

  const check = useCallback(() => {
    const el = box.current;
    if (el) setAtEnd(el.scrollTop + el.clientHeight >= el.scrollHeight - 8);
  }, []);
  const close = useCallback(() => setOpen(false), []);
  useBackToClose(open, close);

  useEffect(() => {
    if (!open) return;
    setAtEnd(false);
    // A short agreement that fits without scrolling can be accepted straight away.
    const id = requestAnimationFrame(check);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, check, close]);

  return (
    <JoinVerifyContext.Provider value={setEmailOk}>
    <ActionForm action={action} submitLabel={submitLabel} resetOnSuccess submitDisabled={!accepted || !emailOk}>
      {children}
      {!emailOk && <p className="text-sm text-muted" data-testid="email-need">{t("jvNeedVerify")}</p>}
      <div className="space-y-1">
        {accepted ? (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700" data-testid="agreement-accepted">{t("jnAgrDone")}</p>
        ) : (
          <p className="text-sm text-muted" data-testid="agreement-need">{t("jnAgrNeed")}</p>
        )}
        <button type="button" onClick={() => setOpen(true)} className="tap text-sm font-semibold text-brand-700 underline" data-testid="agreement-open">
          {t("jnAgrLink")}
        </button>
        <input type="hidden" name="agree" value={accepted ? "yes" : ""} />
      </div>
      {open && mounted &&
        createPortal(
          <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={(e) => e.target === e.currentTarget && close()}>
            <div role="dialog" aria-modal="true" aria-label={t("agrViewTitle")} className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" data-testid="agreement-popup">
              <div className="flex items-start justify-between gap-3 border-b border-line p-4">
                <h2 className="text-lg font-bold text-brand-900">{t("agrViewTitle")}</h2>
                <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-canvas text-xl leading-none text-muted" onClick={close} aria-label={t("close")} data-testid="agreement-close">
                  ×
                </button>
              </div>
              <div ref={box} onScroll={check} className="min-h-0 flex-1 overflow-y-auto p-4" data-testid="agreement-scroll">
                {agreement}
              </div>
              <div className="border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {!atEnd && <p className="mb-2 text-center text-xs text-muted">{t("jnAgrScroll")}</p>}
                <button
                  type="button"
                  className="btn-primary w-full justify-center"
                  disabled={!atEnd}
                  onClick={() => {
                    setAccepted(true);
                    close();
                  }}
                  data-testid="agreement-accept"
                >
                  {t("agrAccept")}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </ActionForm>
    </JoinVerifyContext.Provider>
  );
}
