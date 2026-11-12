"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Characters a file name may not have on common systems. */
const clean = (n: string) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").trim();

/**
 * Download the receipt as a PDF. The file name starts as the payment reference number; the person may type another one.
 * Where the browser can ask "save as" (Chrome on a computer) it does, with this name already filled in.
 */
export function ReceiptDownload({ href, defaultName, className = "" }: { href: string; defaultName: string; className?: string }) {
  const t = useT();
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const file = () => {
    const n = clean(name) || defaultName;
    return /\.pdf$/i.test(n) ? n : `${n}.pdf`;
  };
  async function save() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(href, { credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }> };
      if (w.showSaveFilePicker) {
        try {
          const h = await w.showSaveFilePicker({ suggestedName: file(), types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }] });
          const wr = await h.createWritable();
          await wr.write(blob);
          await wr.close();
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") return; // they closed the box
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      setErr(t("rcDownloadFail"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`flex flex-wrap items-end gap-2 ${className}`} data-testid="receipt-download">
      <label className="min-w-0 flex-1 text-left">
        <span className="label">{t("rcFileName")}</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label={t("rcFileName")} data-testid="receipt-filename" maxLength={80} />
      </label>
      <button type="button" className="btn-primary" disabled={busy} onClick={save} data-testid="receipt-download-btn">
        {busy ? "…" : t("rcDownload")}
      </button>
      {err && <p role="alert" className="w-full text-xs text-red-700">{err}</p>}
    </div>
  );
}
