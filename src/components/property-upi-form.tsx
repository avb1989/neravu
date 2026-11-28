"use client";

import { useActionState, useState, startTransition } from "react";
import { savePropertyUpi } from "@/app/actions/properties";
import { QrUpload } from "@/components/qr-upload";
import { useI18n } from "@/lib/i18n/client";

type Saved = { text: string; upiId: string; name: string; image: string };

/**
 * "Rent for this PG goes to...": the owner's main UPI ID, or this PG's own. With the owner's QR mode the PG's own QR is picked as a picture;
 * otherwise a UPI ID is typed, and can be copied from another PG that already has one.
 */
export function PropertyUpiForm({
  propertyId,
  mode,
  mainUpi,
  upiId,
  savedQr,
  others,
}: {
  propertyId: string;
  mode: "UPI" | "QR";
  mainUpi: string;
  upiId: string;
  savedQr: Saved | null;
  others: { name: string; upiId: string }[];
}) {
  const { t } = useI18n();
  const [state, dispatch, pending] = useActionState(savePropertyUpi.bind(null, propertyId), undefined);
  const [own, setOwn] = useState(!!upiId);
  const [id, setId] = useState(upiId);

  return (
    <form
      className="space-y-3"
      data-testid="property-upi-form"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(() => dispatch(new FormData(e.currentTarget)));
      }}
    >
      <p className="text-sm font-semibold text-brand-900">{t("pupTitle")}</p>
      <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${!own ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>
        <input type="radio" name="own" value="no" checked={!own} onChange={() => setOwn(false)} className="mt-1 h-4 w-4" />
        <span>
          <span className="block text-sm font-semibold text-brand-900">{t("pupMain")}</span>
          <span className="block break-all text-xs text-muted">{mainUpi || t("pupNoMain")}</span>
        </span>
      </label>
      <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${own ? "border-brand-500 bg-brand-50" : "border-line bg-white"}`}>
        <input type="radio" name="own" value="yes" checked={own} onChange={() => setOwn(true)} className="mt-1 h-4 w-4" />
        <span className="block text-sm font-semibold text-brand-900">{t("pupOwn")}</span>
      </label>
      {own && (
        <div className="space-y-2 pl-1">
          {mode === "QR" ? (
            <QrUpload saved={savedQr} />
          ) : (
            <>
              <label className="block">
                <span className="label">{t("upiIdLabel")}</span>
                <input name="upiId" className="input" value={id} onChange={(e) => setId(e.target.value)} placeholder="name@bank" data-testid="property-upi-id" />
              </label>
              {others.length > 0 && (
                <label className="block">
                  <span className="label">{t("pupCopy")}</span>
                  <select className="input" value="" onChange={(e) => e.target.value && setId(e.target.value)}>
                    <option value="">{t("pupCopyPick")}</option>
                    {others.map((o) => (
                      <option key={o.name} value={o.upiId}>
                        {o.name} · {o.upiId}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          <p className="text-xs text-muted">{t("pupHint")}</p>
        </div>
      )}
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && !state.error && <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{state.ok}</p>}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? t("saving") : t("save")}
      </button>
    </form>
  );
}
