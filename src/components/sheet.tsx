"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { useBackToClose } from "@/lib/use-back-close";

type SheetApi = { close: (message?: string) => void };
const SheetCtx = createContext<SheetApi | null>(null);
/** Inside a sheet: lets a form close it when it has saved. null outside a sheet. */
export const useSheet = () => useContext(SheetCtx);

/**
 * A panel that slides up from the bottom on a phone and sits in the middle on a laptop. Esc, the ×, or a
 * tap outside closes it. Nothing on the page collapses: every action opens one of these from a button.
 */
export function Sheet({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const t = useT();
  useBackToClose(open, onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  // Drawn at the top of the page: a parent with a blur or transform (like the sticky header) would otherwise
  // become the box that "fixed" is measured from, and the sheet would end up off screen.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl ${wide ? "max-w-3xl" : "max-w-xl"}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-brand-900">{title}</h2>
          <button type="button" className="-mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-canvas text-xl leading-none text-muted" onClick={onClose} aria-label={t("close")}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * A button that opens a sheet with a form (or anything) inside. `className` is the button's look
 * ("btn-primary", "btn-secondary btn-sm", ...). A form inside that saves closes the sheet and a short
 * confirmation shows. `openByDefault` is for pages that are about this one thing.
 */
export function SheetButton({
  label,
  title,
  children,
  className = "btn-secondary",
  wide = false,
  openByDefault = false,
  testid,
}: {
  label: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
  wide?: boolean;
  openByDefault?: boolean;
  testid?: string;
}) {
  const [open, setOpen] = useState(openByDefault);
  const [toast, setToast] = useState<string | null>(null);
  const close = useCallback((message?: string) => {
    setOpen(false);
    if (message) setToast(message);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} data-testid={testid} data-saved={toast ? "1" : undefined}>
        {toast ? <span aria-hidden>✓ </span> : null}
        {label}
      </button>
      {toast && <Toast message={toast} />}
      <Sheet open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        <SheetCtx.Provider value={{ close }}>{children}</SheetCtx.Provider>
      </Sheet>
    </>
  );
}

function Toast({ message }: { message: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <span role="status" className="no-print fixed inset-x-4 bottom-24 z-[60] mx-auto max-w-md rounded-2xl bg-brand-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg sm:bottom-8">
      ✓ {message}
    </span>,
    document.body,
  );
}
