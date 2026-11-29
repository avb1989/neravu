"use client";

import { useActionState, useEffect, useRef, useState, startTransition, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { useSheet } from "@/components/sheet";
import { guarded } from "@/lib/safe-action";
import { toast } from "@/components/toast";

export type FormState = { error?: string; ok?: string; at?: number } | undefined;
export type FormAction = (state: FormState, formData: FormData) => Promise<FormState>;

/**
 * Form wrapper for server actions: shows errors and success messages, keeps
 * the user's input on error, and optionally clears the form on success.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  submitClassName = "btn-primary",
  resetOnSuccess = false,
  className = "space-y-4",
  cols = false,
  confirm,
  footer,
  submitDisabled = false,
  beforeSubmit,
}: {
  action: FormAction;
  children?: ReactNode;
  submitLabel: string;
  submitClassName?: string;
  resetOnSuccess?: boolean;
  className?: string;
  /** Lay fields out in 1/2/3 columns as the screen widens (full-width form cards). */
  cols?: boolean | "pairs";
  confirm?: string;
  footer?: ReactNode;
  /** Keep the button off until the form is complete (the server checks again). */
  submitDisabled?: boolean;
  /** Runs in the click itself, so it may open another window; return false to stop the submit. */
  beforeSubmit?: (fd: FormData) => boolean | void;
}) {
  const t = useT();
  const [state, dispatch, pending] = useActionState<FormState, FormData>((prev, fd) => guarded(() => action(prev, fd), () => ({ error: t("netError"), at: Date.now() })), undefined);
  const ref = useRef<HTMLFormElement>(null);
  const sheet = useSheet();

  // For a few seconds after it has saved, the button says "✓ Saved", so there is no doubt.
  const [justSaved, setJustSaved] = useState(false);
  const okRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
    // A form in a sheet closes it when it has saved, and the sheet's button shows what happened.
    if (state?.ok && !state.error) {
      sheet?.close(state.ok);
      // Not in a sheet: the message also floats above the page, so it is seen even when the form is long.
      if (!sheet) toast(`✓ ${state.ok}`);
      setJustSaved(true);
      okRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const id = setTimeout(() => setJustSaved(false), 3500);
      return () => clearTimeout(id);
    }
    setJustSaved(false);
  }, [state, resetOnSuccess, sheet]);

  return (
    <form
      ref={ref}
      className={
        sheet && cols
          ? "grid items-start gap-x-3 gap-y-3 sm:grid-cols-2" // a sheet is narrow: at most two columns
          : cols === "pairs"
            ? "grid grid-cols-2 items-start gap-x-3 gap-y-3 lg:grid-cols-3 lg:gap-x-4"
            : cols
              ? "grid items-start gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-3"
              : className
      }
      onSubmit={(e) => {
        e.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const fd = new FormData(e.currentTarget);
        if (beforeSubmit && beforeSubmit(fd) === false) return;
        startTransition(() => dispatch(fd));
      }}
    >
      {children}
      {state?.error && (
        <div role="alert" className="col-span-full rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {/* Several problems come one per line and are shown as a list, so they can all be fixed at once. */}
          {state.error.includes("\n") ? (
            <ul className="list-disc space-y-1 pl-4">
              {state.error.split("\n").map((line, k) => (
                <li key={k}>{line}</li>
              ))}
            </ul>
          ) : (
            state.error
          )}
        </div>
      )}
      {state?.ok && !state.error && (
        <p ref={okRef} role="status" className="col-span-full rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700" data-testid="saved-note">
          ✓ {state.ok}
        </p>
      )}
      <div className="col-span-full flex flex-wrap items-center gap-3">
        <button type="submit" className={submitClassName} disabled={pending || submitDisabled}>
          {pending ? t("saving") : justSaved ? `✓ ${t("saved")}` : submitLabel}
        </button>
        {footer}
      </div>
    </form>
  );
}
