"use client";

import { useEffect, useRef, useState } from "react";
import { DropZone } from "@/components/drop-zone";
import { shrinkImage } from "@/lib/image";
import { useI18n } from "@/lib/i18n/client";
import { AttachmentButton, PhotoThumb } from "@/components/photo-lightbox";
import { AppIcon } from "@/components/icons";

/** Photos bigger than this that cannot be made smaller in the browser are refused (the upload limit). */
const MAX_RAW = 3_500_000;
/** A PDF is sent as it is, so it must stay under the upload limit. */
const MAX_PDF = 3_000_000;
/** An image this phone cannot open (TIFF, some HEIC...) is sent as it is for the server to convert: it must fit the upload limit. */
const MAX_SEND = 2_800_000;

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

const toBase64 = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).slice(String(r.result).indexOf(",") + 1));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

/** Marks the preview as a PDF, or an image this phone cannot show (there is no picture to show). */
const PDF_PREVIEW = "pdf";
const FILE_PREVIEW = "file";

type ReadResult = { status: "ok" | "unreadable" | "unsupported" | "off"; type: string | null; number: string | null; name?: string | null; gender?: "MALE" | "FEMALE" | null; sig: string } | { error: string };

/** Put a value into a text box the way typing would, so anything watching the form (a draft saver) notices. */
function setBox(el: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * ID proof as a photo or a PDF. The type and number are read from the photo and shown for a check; they cannot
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
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ReadResult | null>(null);
  // What the ID filled into the form as a head start: the name box and the gender. The person can change both; only a box still holding what the ID put there is replaced by a newer photo.
  const autoName = useRef<string | null>(null);
  const [filled, setFilled] = useState({ name: false, gender: false });
  const fillForm = (a: ReadResult) => {
    if ("error" in a || a.status !== "ok") return;
    const form = photoField.current?.form;
    if (!form) return;
    const box = form.elements.namedItem("name");
    if (a.name && box instanceof HTMLInputElement && (!box.value.trim() || box.value === autoName.current)) {
      setBox(box, a.name);
      autoName.current = a.name;
    }
    if (a.gender) form.dispatchEvent(new CustomEvent("neravu:id-gender", { detail: a.gender }));
    // The notes say what is true now: a box the person changed is no longer "filled from the ID".
    const fs = form.querySelector("[data-testid=gender-field]");
    const picked = fs?.querySelector<HTMLInputElement>("input[name=gender]:checked")?.value;
    setFilled({
      name: box instanceof HTMLInputElement && !!autoName.current && box.value === autoName.current,
      gender: !!picked && fs?.getAttribute("data-from-id") === picked,
    });
  };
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
      autoName.current = null;
      setFilled({ name: false, gender: false });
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
  const readId = async (image: string, mediaType: string): Promise<ReadResult> => {
    for (let tries = 0; tries < 2; tries++) {
      try {
        const r = await fetch("/api/id/read", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ image, mediaType, propertyId }),
          signal: AbortSignal.timeout(45_000),
        });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j && typeof j.status === "string") return j as ReadResult;
        if (r.status === 429) return { error: t("tryAgainLater") };
        if (r.status === 413) return { error: t(mediaType === "application/pdf" ? "idPdfBig" : "idErrBig") };
        if (r.status === 422) return { error: t("idPdfLocked") };
        if (r.status === 415) return { error: t("idErrHeic") };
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
      // A PDF (e.g. from DigiLocker) goes as it is, if it is small enough and not locked with a password.
      const head = String.fromCharCode(...new Uint8Array(bytes.slice(0, 5)));
      if (head === "%PDF-") {
        if (bytes.byteLength > MAX_PDF) {
          setPreview(null);
          setRes({ error: t("idPdfBig") });
          return;
        }
        if (new TextDecoder("latin1").decode(bytes).includes("/Encrypt")) {
          setPreview(null);
          setRes({ error: t("idPdfLocked") });
          return;
        }
        const b64 = await toBase64(new Blob([bytes], { type: "application/pdf" }));
        setCarry(b64);
        setPreview(PDF_PREVIEW);
        const pdfAnswer = await readId(b64, "application/pdf");
        fillForm(pdfAnswer);
        setRes(pdfAnswer);
        return;
      }
      if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
        setPreview(null);
        setRes({ error: t("idBadPhoto") });
        return;
      }
      // Any image: the phone makes it a small JPEG when it can open it. If it cannot (TIFF, HEIC on some
      // phones...), it goes as it is and the server converts it.
      const raw = new Blob([bytes], { type: file.type || "application/octet-stream" });
      const small = await shrinkAny(raw);
      const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
      if (!small && bytes.byteLength > MAX_SEND) {
        setPreview(null);
        setRes({ error: t(heic ? "idErrHeic" : "idErrBig") });
        return;
      }
      const b64 = small ?? (await toBase64(raw));
      const mediaType = small ? "image/jpeg" : heic ? "image/heic" : raw.type.startsWith("image/") ? raw.type : "application/octet-stream";
      // The photo goes with the form as text, not as a file upload: that gets through everywhere.
      setCarry(b64);
      setPreview(small ? `data:image/jpeg;base64,${b64}` : FILE_PREVIEW);
      const answer = await readId(b64, mediaType);
      fillForm(answer);
      // The server could not open it either: nothing to send with the form.
      if ("error" in answer) {
        setCarry(null);
        setPreview(null);
      }
      setRes(answer);
      return;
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
      <input type="hidden" name="idState" value={ok?.status === "unsupported" ? "unsupported" : ""} />
      {carry && <input type="hidden" name="idPhotoData" value={carry} />}

      {!preview && current?.photoUrl && (
        <div className="flex items-center gap-3 rounded-xl bg-canvas p-3">
          {current.pdf ? (
            <AttachmentButton src={current.photoUrl} alt={t("idSeePhoto")} kind="pdf" className="grid h-16 w-24 shrink-0 place-items-center rounded-lg border border-line bg-white text-sm font-bold text-red-700">
              <AppIcon name="file" className="mr-1 inline h-4 w-4 align-text-bottom" />PDF
            </AttachmentButton>
          ) : (
            <PhotoThumb src={current.photoUrl} alt={t("idSeePhoto")} className="h-16 w-24" />
          )}
          <div className="text-sm">
            <p className="text-xs text-muted">{t("idSaved")}</p>
            <p className="font-semibold text-brand-900">{current.number ? t("idReadAs", { type: current.type ?? "ID", number: current.number }) : t("idNotRead")}</p>
          </div>
        </div>
      )}

      <DropZone kind="box">
      <div className="grid grid-cols-2 gap-2">
        <label className={btn} onClick={openPicker}>
          <AppIcon name="camera" className="h-4 w-4" /> {preview ? t("idRetake") : current?.photoUrl ? t("idReplace") : t("idTake")}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.currentTarget)} data-testid="id-take" />
        </label>
        <label className={btn} onClick={openPicker}>
          <AppIcon name="file" className="h-4 w-4" /> {t("idChoose")}
          <input type="file" accept="image/*,.heic,.heif,.tif,.tiff,.avif,application/pdf,.pdf" className="sr-only" onChange={(e) => onFile(e.currentTarget)} data-testid="id-choose" />
        </label>
      </div>
      </DropZone>

      {inApp && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">{t("idInApp")}</p>}
      {noPhoto && !preview && !busy && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700" role="status">{t("idNoPhotoCame")}</p>}
      {!preview && res && "error" in res && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid="id-error">{res.error}</p>}
      {busy && !preview && <p className="text-sm text-muted" role="status">{t("idOpening")}</p>}

      {preview && (
        <div className="flex items-start gap-3 rounded-xl border border-line bg-white p-3">
          {preview === PDF_PREVIEW || preview === FILE_PREVIEW ? (
            <span className="grid h-20 w-28 shrink-0 place-items-center rounded-lg border border-line bg-canvas text-sm font-bold text-red-700" data-testid={preview === PDF_PREVIEW ? "id-pdf" : "id-file"}>
              <span><AppIcon name={preview === PDF_PREVIEW ? "file" : "image"} className="mr-1 inline h-4 w-4 align-text-bottom" />{preview === PDF_PREVIEW ? "PDF" : "✓"}</span>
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
                {ok.type === "Aadhaar" && ok.number && !ok.number.includes("X") && <p className="text-sm font-semibold text-brand-700" data-testid="id-aadhaar-valid">{t("idAadhaarValid")}</p>}
                {ok.type === "Aadhaar" && ok.number?.includes("X") && <p className="text-xs text-muted">{t("idAadhaarMasked")}</p>}
                {filled.name && <p className="text-xs font-semibold text-brand-700" data-testid="id-name-filled">{t("idNameFilled")}</p>}
                {filled.gender && <p className="text-xs font-semibold text-brand-700" data-testid="id-gender-filled">{t("idGenderFilled")}</p>}
                <p className="text-xs text-muted">{t("idReadOk")}</p>
              </>
            )}
            {ok?.status === "unreadable" && <p className="text-red-700" data-testid="id-unreadable">{t("idUnreadable")}</p>}
            {ok?.status === "unsupported" && <p className="text-red-700" data-testid="id-unsupported">{t("idTypeNotAccepted")}</p>}
            {ok?.status === "off" && <p className="text-muted">{t("idOffSaved")}</p>}
            {res && "error" in res && <p className="text-red-700">{res.error}</p>}
          </div>
        </div>
      )}
      <p className="text-xs text-muted">{t("idHint")}</p>
    </div>
  );
}
