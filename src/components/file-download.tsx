"use client";

import { useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * A button that downloads a file without leaving the page. A plain link to a file takes an installed app (the home-screen version) to the file itself, a
 * bare preview with no Back, no close and no zoom, and the person is stuck. This fetches the file here and hands it to the phone to save, so the screen stays
 * exactly where it is. Where the browser can ask "save as" it does; otherwise it is an ordinary download.
 */
export function FileDownload({ href, fileName, mime, className = "btn-primary justify-center", testid, children }: { href: string; fileName: string; mime: string; className?: string; testid?: string; children: ReactNode }) {
  const t = useT();
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  async function save() {
    setState("busy");
    try {
      const res = await fetch(href, { credentials: "same-origin" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = new Blob([await res.blob()], { type: mime });
      const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }> };
      if (w.showSaveFilePicker) {
        try {
          const ext = fileName.slice(fileName.lastIndexOf("."));
          const h = await w.showSaveFilePicker({ suggestedName: fileName, types: [{ description: ext.slice(1).toUpperCase(), accept: { [mime]: [ext] } }] });
          const wr = await h.createWritable();
          await wr.write(blob);
          await wr.close();
          setState("done");
          return;
        } catch (e) {
          if ((e as Error).name === "AbortError") {
            setState("idle"); // they closed the box
            return;
          }
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState("done");
    } catch {
      setState("fail");
    }
  }
  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={className} disabled={state === "busy"} onClick={save} data-testid={testid}>
        {state === "busy" ? "…" : state === "done" ? <span aria-hidden>✓&nbsp;</span> : null}
        {state === "busy" ? t("saving") : children}
      </button>
      {state === "done" && <p role="status" className="text-center text-xs font-semibold text-brand-700" data-testid="download-done">{t("fileDownloaded")}</p>}
      {state === "fail" && <p role="alert" className="text-center text-xs text-red-700">{t("rcDownloadFail")}</p>}
    </div>
  );
}
