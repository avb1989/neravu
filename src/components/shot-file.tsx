"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";

const SHRINK_ABOVE = 1_500_000; // bytes: a normal screenshot is left alone
const LIMIT = 3_800_000; // the server takes at most 4 MB per request

/** A small picture of a UPI "payment successful" screen with the UTR circled: shows what the screenshot must look like. */
function ExampleShot({ caption }: { caption: string }) {
  return (
    <div className="flex w-[7.2rem] shrink-0 flex-col" aria-hidden="true" data-testid="shot-example">
      <div className="rounded-xl border border-[#bfe3cc] bg-gradient-to-b from-[#e9f7ee] to-white p-2 text-[9px] leading-snug text-[#172030]">
        <p className="font-bold">Payment successful</p>
        <p>₹ 7,000</p>
        <p>To name@bank</p>
        <p className="mt-0.5">UTR</p>
        <p className="inline-block rounded border-2 border-[#e0245e] px-0.5 font-extrabold text-[#e0245e]">4123 5678 9012</p>
      </div>
      <p className="mt-1 text-[10.5px] leading-tight font-semibold text-muted">{caption}</p>
    </div>
  );
}

/**
 * The screenshot picker: one big tap area (with an example of what to upload next to it), then a preview of the chosen picture with
 * what will be checked. A big picture (a photo of the screen, a very large screenshot) is shrunk on the phone first, so the
 * upload never fails on size. `onPick` says whether a usable picture is chosen, so the Send button can be switched on.
 */
export function ShotFile({ amount, onPick }: { amount: string; onPick: (picked: boolean) => void }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const id = useRef(`shot-${Math.random().toString(36).slice(2, 8)}`).current;
  return (
    <div className="space-y-3">
      <input
        ref={ref}
        id={id}
        name="screenshot"
        type="file"
        accept="image/*"
        required
        className="sr-only"
        data-testid="shot-file"
        aria-label={t("pxZoneTitle")}
        onChange={async (e) => {
          setMsg("");
          const input = e.currentTarget;
          let file = input.files?.[0];
          if (!file) {
            setPreview(null);
            onPick(false);
            return;
          }
          // While the picture is being shrunk the form cannot be sent: the browser stops the submit until this is cleared.
          input.setCustomValidity(t("pxWait"));
          if (file.size > SHRINK_ABOVE) {
            try {
              const { base64 } = await shrinkImage(file, 2200, 0.88);
              const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
              file = new File([bytes], "screenshot.jpg", { type: "image/jpeg" });
              const dt = new DataTransfer();
              dt.items.add(file);
              input.files = dt.files;
            } catch {
              /* the browser could not open it: the server will say so */
            }
          }
          input.setCustomValidity("");
          if (file.size > LIMIT) {
            input.value = "";
            setPreview(null);
            onPick(false);
            setMsg(t("pxBig"));
            return;
          }
          setPreview(URL.createObjectURL(file));
          onPick(true);
        }}
      />
      {!preview ? (
        <div className="flex items-stretch gap-3">
          <ExampleShot caption={t("pxExampleCap")} />
          <label
            htmlFor={id}
            className="flex min-h-[9.5rem] flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50 px-3 py-4 text-center active:bg-brand-100"
            data-testid="shot-zone"
          >
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-brand-700" strokeWidth="1.8" aria-hidden="true"><path d="M12 16V5m0 0l-4 4m4-4l4 4M5 19h14" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="mt-1.5 text-[15px] leading-tight font-bold text-brand-700">{t("pxZoneTitle")}</span>
            <span className="mt-1 text-xs text-muted">{t("pxZoneHint")}</span>
          </label>
        </div>
      ) : (
        <div className="space-y-3" data-testid="shot-picked">
          <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="" className="h-24 w-16 shrink-0 rounded-lg border border-line object-cover object-top" data-testid="shot-preview" />
            <div className="min-w-0">
              <p className="font-bold text-brand-900">{t("pxAdded")}</p>
              <label htmlFor={id} className="mt-1 inline-block cursor-pointer text-sm font-semibold text-brand-700 underline" data-testid="shot-change">{t("pxChange")}</label>
            </div>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-muted">{t("pxWillCheck")}</p>
            <ul className="space-y-1 text-sm">
              {(["pxChkAmt", "pxChkUtr", "pxChkPayee"] as const).map((k) => (
                <li key={k} className="flex items-start gap-2"><span className="font-extrabold text-green-700">✓</span><span>{t(k, { amt: amount })}</span></li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {msg && <p className="text-sm text-red-700" role="alert" data-testid="shot-size-error">{msg}</p>}
    </div>
  );
}
