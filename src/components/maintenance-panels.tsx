"use client";

import { useActionState, useEffect, useRef, useState, startTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";
import { reportProblem, thingDone } from "@/app/actions/maintenance";
import { AddCarePhoto, type CareOptions } from "@/components/care-fields";
import type { FormAction, FormState } from "@/components/action-form";

/** A panel that slides up from the bottom (centred on a laptop). Esc or the backdrop closes it. */
function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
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
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold text-brand-900">{title}</h2>
          <button type="button" className="rounded-full px-2 text-2xl leading-none text-muted" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Take or choose a photo; shrunk in the browser; carried in a hidden field. */
function PhotoPick({ name, label, testid }: { name: string; label: string; testid: string }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-line bg-canvas p-2 text-sm font-semibold text-brand-900"
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/jpeg;base64,${img}`} alt="" className="h-14 w-20 rounded-lg object-cover" />
        ) : null}
        <span>{busy ? t("clReading") : img ? t("mtPhotoChange") : label}</span>
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid={testid}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          const s = await shrinkImage(f).catch(() => null);
          e.target.value = "";
          setBusy(false);
          if (s) setImg(s.base64);
        }}
      />
      {img && <input type="hidden" name={name} value={img} />}
    </div>
  );
}

/**
 * The Done button on a thing: one panel with an optional photo, what was paid (the usual cost filled in),
 * and the bill (a photo, "no bill", or nothing paid). Shows when it is next due.
 */
export function DonePanel({ thingId, title, usualCost, next, every, label }: { thingId: string; title: string; usualCost: number | null; next: string | null; every: string | null; label?: string }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [bill, setBill] = useState<"photo" | "none" | "nopay">(usualCost ? "photo" : "nopay");
  const [changeDate, setChangeDate] = useState(false);
  const [state, dispatch, pending] = useActionState(thingDone.bind(null, thingId) as FormAction, undefined as FormState);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      setToast(state.ok);
      router.refresh();
      const id = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(id);
    }
  }, [state, router]);
  return (
    <>
      <button
        type="button"
        className="btn-primary btn-sm"
        onClick={() => {
          // Start fresh each time: the usual cost may have changed since the page loaded.
          setBill(usualCost ? "photo" : "nopay");
          setChangeDate(false);
          setOpen(true);
        }}
        data-testid="done-open"
      >
        {label ?? t("mtDone")}
      </button>
      {toast && (
        <span role="status" className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-md rounded-2xl bg-brand-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg sm:bottom-8">
          ✓ {toast}
        </span>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={t("mtDoneQ", { title })}>
        <form
          className="space-y-4"
          data-testid="done-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => dispatch(fd));
          }}
        >
          <PhotoPick name="workPhoto" label={t("mtAddPhotoOpt")} testid="done-work-photo" />
          {bill !== "nopay" && (
            <label className="block">
              <span className="label">{t("mtPaid")}</span>
              <input name="amount" inputMode="numeric" className="input" defaultValue={usualCost ?? ""} placeholder="₹" />
              {usualCost ? <span className="text-xs text-muted">{t("mtUsualAmount")}</span> : null}
            </label>
          )}
          <fieldset>
            <legend className="label">{t("mtBill")}</legend>
            <div className="flex flex-wrap gap-2">
              {(["photo", "none", "nopay"] as const).map((b) => (
                <label key={b} className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${bill === b ? "bg-brand-600 text-white ring-brand-600" : "bg-white ring-line"}`}>
                  <input type="radio" name="bill" value={b} className="sr-only" checked={bill === b} onChange={() => setBill(b)} />
                  {t(b === "photo" ? "mtBillPhoto" : b === "none" ? "mtNoBill" : "mtNothingPaid")}
                </label>
              ))}
            </div>
          </fieldset>
          {bill === "photo" && (
            <>
              <PhotoPick name="billPhoto" label={t("mtBillPhotoTake")} testid="done-bill-photo" />
              <p className="text-xs text-muted">{t("mtBillLater")}</p>
            </>
          )}
          {next && (
            <p className="text-sm text-muted">
              {t("mtNextOn", { date: next, every: every ?? "" })}{" "}
              <button type="button" className="font-semibold text-brand-600 underline" onClick={() => setChangeDate((v) => !v)}>
                {t("mtChange")}
              </button>
            </p>
          )}
          {changeDate && <input type="date" name="nextDate" className="input" />}
          {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
          <button type="submit" className="btn-primary w-full" disabled={pending}>
            {pending ? t("saving") : t("save")}
          </button>
        </form>
      </Sheet>
    </>
  );
}

/** "+ Report a problem / bill": something broken, or a bill / photo of work (read by Neravu). */
export function ReportPanel({ options }: { options: CareOptions }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"pick" | "broken" | "photo">("pick");
  const [state, dispatch, pending] = useActionState(reportProblem as FormAction, undefined as FormState);
  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      setMode("pick");
      router.refresh();
    }
  }, [state, router]);
  const close = () => {
    setOpen(false);
    setMode("pick");
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-accent" onClick={() => setOpen(true)} data-testid="report-open">
          {t("mtReport")}
        </button>
        {state?.ok && <span role="status" className="text-sm font-semibold text-brand-700">✓ {state.ok}</span>}
      </div>
      <Sheet open={open} onClose={close} title={t("mtReportTitle")}>
        {mode === "pick" && (
          <div className="grid gap-3">
            <button type="button" className="flex items-center gap-3 rounded-2xl border border-line p-4 text-left hover:bg-red-50" onClick={() => setMode("broken")} data-testid="report-broken">
              <span className="text-2xl">⚠️</span>
              <span>
                <span className="block font-semibold text-brand-900">{t("mtBroken")}</span>
                <span className="block text-sm text-muted">{t("mtBrokenHint")}</span>
              </span>
            </button>
            <button type="button" className="flex items-center gap-3 rounded-2xl border border-line p-4 text-left hover:bg-brand-50" onClick={() => setMode("photo")} data-testid="report-photo">
              <span className="text-2xl">🧾</span>
              <span>
                <span className="block font-semibold text-brand-900">{t("mtBillOrPhoto")}</span>
                <span className="block text-sm text-muted">{t("mtBillOrPhotoHint")}</span>
              </span>
            </button>
          </div>
        )}
        {mode === "broken" && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              startTransition(() => dispatch(fd));
            }}
          >
            <label className="block">
              <span className="label">{t("clWhatBroken")}</span>
              <input name="title" className="input" required maxLength={200} placeholder={t("mtBrokenPh")} />
            </label>
            <PhotoPick name="photo" label={t("mtAddPhotoOpt")} testid="broken-photo" />
            {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={pending}>
              {t("mtSendReport")}
            </button>
          </form>
        )}
        {mode === "photo" && <AddCarePhoto options={options} onSaved={close} />}
      </Sheet>
    </>
  );
}
