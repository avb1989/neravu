"use client";

import { useRef, useState } from "react";
import jsQR from "jsqr";
import { useT } from "@/lib/i18n/client";
import { parseUpiQr } from "@/lib/upi";

type Saved = { text: string; upiId: string; name: string; image: string };

/** Read a QR code out of a picture (the whole screenshot is fine). Tries a few sizes, since big screenshots can hide a QR. */
async function readQr(file: File): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  for (const max of [1400, 900, 600]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, w, h);
    const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "attemptBoth" });
    if (r?.data) return r.data;
  }
  return null;
}

/**
 * The owner adds their own UPI QR by picking a picture of it (a screenshot from their UPI or merchant app, or a photo).
 * The code is read here, on the phone; only the text inside it is saved.
 */
export function QrUpload({ saved }: { saved: Saved | null }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{ text: string; upiId: string; name: string } | null>(saved);
  const [preview, setPreview] = useState<string | null>(saved?.image ?? null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      const text = await readQr(file);
      const parsed = text ? parseUpiQr(text) : null;
      if (!parsed) {
        setError(text ? t("qrNotUpi") : t("qrReadFail"));
      } else {
        setFound(parsed);
        setPreview(URL.createObjectURL(file));
      }
    } catch {
      setError(t("qrReadFail"));
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-3" data-testid="qr-upload">
      <input type="hidden" name="payQr" value={found?.text ?? ""} />
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0])} data-testid="qr-file" />
      {found && preview && (
        <div className="flex items-center gap-3 rounded-xl bg-canvas p-3" data-testid="qr-found">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt={t("qrAlt")} className="h-24 w-24 shrink-0 rounded-lg object-contain ring-1 ring-line" />
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-brand-900">{t("qrPaysTo")}</p>
            {found.name && <p className="break-words text-ink">{found.name}</p>}
            <p className="break-all font-mono text-xs text-muted">{found.upiId}</p>
          </div>
        </div>
      )}
      <button type="button" className="btn-secondary" onClick={() => input.current?.click()} disabled={reading}>
        {reading ? t("qrReading") : found ? t("qrChange") : t("qrPick")}
      </button>
      <p className="text-xs text-muted">{t("qrHint")}</p>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
