"use client";

import { useActionState, useEffect, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { reportProblem, thingDone } from "@/app/actions/maintenance";
import { AddCarePhoto, type CareOptions } from "@/components/care-fields";
import { Sheet } from "@/components/sheet";
import { PhotoPick } from "@/components/photo-pick";
import type { FormAction, FormState } from "@/components/action-form";
import { AppIcon, Glyph } from "@/components/icons";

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
              <span className="text-brand-700"><AppIcon name="alert" className="h-7 w-7" /></span>
              <span>
                <span className="block font-semibold text-brand-900">{t("mtBroken")}</span>
                <span className="block text-sm text-muted">{t("mtBrokenHint")}</span>
              </span>
            </button>
            <button type="button" className="flex items-center gap-3 rounded-2xl border border-line p-4 text-left hover:bg-brand-50" onClick={() => setMode("photo")} data-testid="report-photo">
              <span className="text-brand-700"><AppIcon name="receipt" className="h-7 w-7" /></span>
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
