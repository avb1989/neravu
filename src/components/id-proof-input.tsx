"use client";

import { useEffect, useRef, useState } from "react";
import { shrinkImage } from "@/lib/image";
import { pdfToJpeg } from "@/lib/pdf-render";
import { useI18n } from "@/lib/i18n/client";

/** Photos bigger than this that cannot be made smaller in the browser are refused (the upload limit). */
const MAX_RAW = 3_500_000;
/** A PDF cannot be made smaller here, so it must fit in one upload as it is. */
const MAX_PDF = 3 * 1024 * 1024;
/** Shown instead of a picture when the ID is a PDF. */
const PDF_PREVIEW = "pdf";

/** In-app browsers (WhatsApp, Instagram, Facebook...) often cannot hand a photo to a web page. */
export const inAppBrowser = (ua: string) => /WhatsApp|FBAN|FBAV|Instagram|Line\/|; wv\)/i.test(ua);

/** Shrink to a JPEG (base64). Tries the fast way, then the way older phones support. null if the browser cannot open it. */
async function shrinkAny(blob: Blob): Promise<string | null> {
  try {
    return (await shrinkImage(blob as File, 1600, 0.85)).base64;
  } catch {
    /* try the other way */
  }
  try {
    const url = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("decode"));
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    const data = c.toDataURL("image/jpeg", 0.85);
    return data.startsWith("data:image/jpeg") ? data.slice(data.indexOf(",") + 1) : null;
  } catch {
    return null;
  }
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const toBase64 = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(",") + 1));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

type ReadResult = { status: "ok" | "unreadable" | "off" | "locked"; type: string | null; number: string | null; sig: string } | { error: string };

/**
 * ID proof as a photo. The type and number are read from the photo and shown for a check; they cannot
 * be typed. Hidden fields carry the photo and the signed reading to the form's save step.
 */
export function IdProofInput({
  propertyId,
  current,
}: {
  /** The PG, on the public Join page. Left out when the signed-in owner reads the photo. */
  propertyId?: string;
  /** The ID already saved, if any. */
  current?: { photoUrl: string | null; type: string | null; number: string | null; pdf?: boolean };
}) {
  const { t } = useI18n();
  const photoField = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ReadResult | null>(null);
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(inAppBrowser(navigator.userAgent)), []);
  const onFile = (input: HTMLInputElement) => {
    const f = input.files?.[0];
    // Clear the picker only after the photo has been read, so the same photo can be picked again.
    void pick(f).finally(() => {
      input.value = "";
    });
  };

  // The form is cleared after it is sent: clear this box too.
  useEffect(() => {
    const form = photoField.current?.form;
    if (!form) return;
    const clear = () => {
      setPreview(null);
      setRes(null);
      setCarry(null);
    };
    form.addEventListener("reset", clear);
    return () => form.removeEventListener("reset", clear);
  }, []);

  // The photo picker came back without a photo (cancelled, or an in-app browser that cannot pass photos on).
  const [noPhoto, setNoPhoto] = useState(false);
  const [carry, setCarry] = useState<string | null>(null);
  const picking = useRef(false);
  useEffect(() => {
    const onFocus = () => {
      if (!picking.current) return;
      window.setTimeout(() => {
        if (picking.current) setNoPhoto(true);
        picking.current = false;
      }, 1500);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  /** Ask Neravu to read the photo. Always ends with an answer or a message, never waits forever. */
  const readId = async (image: string, mediaType: string, pdfSha?: string): Promise<ReadResult> => {
    for (let tries = 0; tries < 2; tries++) {
      try {
        const r = await fetch("/api/id/read", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ image, mediaType, propertyId, pdfSha }),
          signal: AbortSignal.timeout(mediaType === "application/pdf" ? 58_000 : 45_000),
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j && typeof j.status === "string") return j as ReadResult;
        if (r.status === 429) return { error: t("tryAgainLater") };
        if (r.status === 413) return { error: t("idErrBig") };
        if (r.status >= 500 && tries === 0) continue; // the server had a hiccup: once more
        return { error: t("idBadPhoto") };
      } catch (e) {
        if ((e as Error).name === "TimeoutError") return { error: t("idErrSlow") };
        // No connection or the request was dropped: try once more, then say so.
      }
    }
    return { error: t("idErrSend") };
  };

  const pick = async (file: File | undefined) => {
    picking.current = false;
    // The picker closed with nothing in it: often an in-app browser that cannot pass photos on.
    setNoPhoto(!file);
    if (!file) return;
    setRes(null);
    setBusy(true);
    try {
      // Read the photo straight away: on some phones it cannot be read later, once the picker has closed.
      let bytes: ArrayBuffer;
      try {
        bytes = await file.arrayBuffer();
      } catch {
        setPreview(null);
        setRes({ error: t("idErrOpen") });
        return;
      }
      // A PDF (e-Aadhaar, DigiLocker download, scan) goes as it is.
      const head = new Uint8Array(bytes.slice(0, 5));
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name) || String.fromCharCode(...head) === "%PDF-") {
        if (String.fromCharCode(...head) !== "%PDF-") {
          setPreview(null);
          setRes({ error: t("idErrOpen") });
          return;
        }
        if (bytes.byteLength > MAX_PDF) {
          setPreview(null);
          setRes({ error: t("idErrBigPdf") });
          return;
        }
        const pdf64 = await toBase64(new Blob([bytes], { type: "application/pdf" }));
        setCarry(pdf64);
        setPdfName(file.name || "ID.pdf");
        setPreview(PDF_PREVIEW);
        // Turn its first pages into a picture here and read that: as fast as a photo. The PDF is what is saved.
        const pic = await Promise.race([pdfToJpeg(bytes), new Promise<null>((r) => setTimeout(() => r(null), 20_000))]);
        if (pic === "locked") {
          setRes({ status: "locked", type: null, number: null, sig: "" });
          return;
        }
        const sha = pic && crypto.subtle ? hex(await crypto.subtle.digest("SHA-256", bytes)) : null;
        setRes(pic && sha ? await readId(pic, "image/jpeg", sha) : await readId(pdf64, "application/pdf"));
        return;
      }
      const raw = new Blob([bytes], { type: file.type || "image/jpeg" });
      const small = await shrinkAny(raw);
      const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
      if (!small && (heic || bytes.byteLength > MAX_RAW)) {
        setPreview(null);
        setRes({ error: t(heic ? "idErrHeic" : "idErrBig") });
        return;
      }
      const b64 = small ?? (await toBase64(raw));
      const mediaType = small ? "image/jpeg" : raw.type;
      // The photo goes with the form as text, not as a file upload: that gets through everywhere.
      setCarry(b64);
      setPreview(`data:${mediaType};base64,${b64}`);
      setRes(await readId(b64, mediaType));
    } finally {
      setBusy(false);
    }
  };

  const openPicker = () => {
    picking.current = true;
  };

  const ok = res && !("error" in res) ? res : null;
  const btn = "flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-line bg-white px-3 py-3 text-base font-semibold text-brand-900 hover:bg-brand-50";
  return (
    <div className="space-y-3" data-testid="id-proof">
      <input ref={photoField} type="hidden" name="idPhotoKind" value="text" />
      <input type="hidden" name="idType" value={ok?.type ?? ""} />
      <input type="hidden" name="idNumber" value={ok?.number ?? ""} />
      <input type="hidden" name="idSig" value={ok?.sig ?? ""} />
      {carry && <input type="hidden" name="idPhotoData" value={carry} />}

      {!preview && current?.photoUrl && (
        <div className="flex items-center gap-3 rounded-xl bg-canvas p-3">
          {current.pdf ? (
            <a href={current.photoUrl} target="_blank" rel="noreferrer" className="grid h-16 w-24 shrink-0 place-items-center rounded-lg border border-line bg-white text-sm font-bold text-red-700">
              📄 PDF
            </a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.photoUrl} alt={t("idSeePhoto")} className="h-16 w-24 rounded-lg object-cover" />
          )}
          <div className="text-sm">
            <p className="text-xs text-muted">{t("idSaved")}</p>
            <p className="font-semibold text-brand-900">{current.number ? t("idReadAs", { type: current.type ?? "ID", number: current.number }) : t("idNotRead")}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className={btn} onClick={openPicker}>
          📷 {preview ? t("idRetake") : current?.photoUrl ? t("idReplace") : t("idTake")}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.currentTarget)} data-testid="id-take" />
        </label>
        <label className={btn} onClick={openPicker}>
          🖼️ {t("idChoosePdf")}
          <input type="file" accept="image/*,application/pdf,.pdf" className="sr-only" onChange={(e) => onFile(e.currentTarget)} data-testid="id-choose" />
        </label>
      </div>

      {inApp && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">{t("idInApp")}</p>}
      {noPhoto && !preview && !busy && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700" role="status">{t("idNoPhotoCame")}</p>}
      {!preview && res && "error" in res && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid="id-error">{res.error}</p>}
      {busy && !preview && <p className="text-sm text-muted" role="status">{t("idOpening")}</p>}

      {preview && (
        <div className="flex items-start gap-3 rounded-xl border border-line bg-white p-3">
          {preview === PDF_PREVIEW ? (
            <span className="grid h-20 w-28 shrink-0 place-items-center rounded-lg border border-line bg-canvas px-1 text-center text-xs font-bold break-all text-red-700" data-testid="id-pdf">
              📄 {pdfName}
            </span>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" />
          )}
          <div className="min-w-0 text-sm" role="status" data-testid="id-result">
            {busy && <p className="text-muted">{t("idReading")}</p>}
            {ok?.status === "ok" && (
              <>
                <p className="text-base font-bold break-words text-brand-900">{t("idReadAs", { type: ok.type ?? "ID", number: ok.number ?? "" })}</p>
                <p className="text-xs text-muted">{t("idReadOk")}</p>
              </>
            )}
            {ok?.status === "unreadable" && <p className="text-red-700">{t(preview === PDF_PREVIEW ? "idUnreadablePdf" : "idUnreadable")}</p>}
            {ok?.status === "locked" && <p className="text-red-700">{t("idPdfLocked")}</p>}
            {ok?.status === "off" && <p className="text-muted">{t("idOffSaved")}</p>}
            {res && "error" in res && <p className="text-red-700">{res.error}</p>}
          </div>
        </div>
      )}
      <p className="text-xs text-muted">{t("idHint")}</p>
    </div>
  );
}
