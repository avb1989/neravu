"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n/client";
import { AppIcon, Glyph } from "@/components/icons";

const ZOOM = 2.5;
const MAX = 5;

/** The cross in the top right corner of a popup. */
function CloseCross({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      data-testid="viewer-close"
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

/**
 * Open and close state for an attachment popup that the phone's Back button (or the browser's) also closes. Opening
 * adds one step to the history, so Back closes the popup and stays on the page. Closing it any other way (the cross,
 * Esc, a tap outside) takes that step off again, so the next Back still goes to the page before. The step is added
 * on the tap itself, not when the popup appears, so it happens exactly once.
 */
export function useAttachmentPopup() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onPop = (e: PopStateEvent) => {
      if (!(e.state && e.state.neravuPopup)) setOpen(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [open]);
  const show = useCallback(() => {
    window.history.pushState({ ...(window.history.state ?? {}), neravuPopup: true }, "");
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    if (window.history.state?.neravuPopup) window.history.back();
  }, []);
  return { open, show, close };
}

/** Esc closes the popup (and only the popup, not a sheet it was opened from); the page behind does not scroll. */
function useEscAndLock(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
}

export type AttachmentKind = "image" | "pdf";

/**
 * An attachment (payment screenshot, ID photo, bill, refund proof) opened in a popup over the page, never in a new
 * tab, so the owner always gets back to where they were: the cross at the top right, Esc, the Back button or a tap
 * outside closes it. A photo works like a magnifying glass: tap a spot to zoom in there, move the mouse (or drag a
 * finger) to look around, the mouse wheel zooms, tap again to zoom out. A PDF is shown in the popup as it is.
 */
export function AttachmentViewer({ src, alt, kind = "image", onClose }: { src: string; alt: string; kind?: AttachmentKind; onClose: () => void }) {
  const t = useT();
  // Two fingers on the photo zoom it (pinch), the way phones do everywhere else.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; s: number } | null>(null);
  const skipClick = useRef(false);
  const spread = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
  const [scale, setScale] = useState(1);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const imgRef = useRef<HTMLImageElement>(null);
  const dragged = useRef(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEscAndLock(onClose);

  // Where the pointer is on the photo, as a percentage: that spot stays under the pointer while zoomed.
  const at = (clientX: number, clientY: number) => {
    const r = imgRef.current?.getBoundingClientRect();
    if (!r) return origin;
    return { x: Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)), y: Math.min(100, Math.max(0, ((clientY - r.top) / r.height) * 100)) };
  };

  if (!mounted) return null;
  // Drawn at the top of the page, above any sheet it was opened from.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      data-testid="attachment-viewer"
      className="no-print fixed inset-0 z-[70] flex flex-col bg-black/95"
      onClick={(e) => {
        // A tap anywhere on the dark area (not on the attachment or a button) closes it.
        if (!(e.target as HTMLElement).closest("img,button,a,iframe")) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-3 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-sm text-white">
        <span className="min-w-0 truncate">{kind === "image" ? (scale > 1 ? t("zoomOutHint") : t("zoomInHint")) : alt}</span>
        <span className="flex shrink-0 items-center gap-2">
          {kind === "image" && (
            <button type="button" className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-xl text-white hover:bg-white/25" aria-label={t("magnify")} onClick={() => setScale((s) => (s > 1 ? 1 : ZOOM))}>
              {scale > 1 ? "−" : "+"}
            </button>
          )}
          <a
            href={`${src}${src.includes("?") ? "&" : "?"}download=1`}
            download
            className="grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label={t("viewerDownload")}
            title={t("viewerDownload")}
            data-testid="viewer-download"
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
            </svg>
          </a>
          <CloseCross onClick={onClose} label={t("close")} />
        </span>
      </div>
      {kind === "pdf" ? (
        <div className="flex flex-1 justify-center px-2 pb-2">
          <iframe src={src} title={alt} className="h-full w-full max-w-4xl rounded-lg bg-white" />
        </div>
      ) : (
        <div
          className="flex flex-1 items-center justify-center overflow-hidden p-2"
          style={{ touchAction: "none" }}
          onPointerDown={(e) => {
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2) {
              pinch.current = { d: spread(), s: scale };
              skipClick.current = true;
              dragged.current = true;
            }
          }}
          onPointerMove={(e) => {
            if (!pointers.current.has(e.pointerId)) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2 && pinch.current) {
              const [a, b] = [...pointers.current.values()];
              setOrigin(at((a.x + b.x) / 2, (a.y + b.y) / 2));
              setScale(Math.min(MAX, Math.max(1, pinch.current.s * (spread() / pinch.current.d))));
            }
          }}
          onPointerUp={(e) => {
            pointers.current.delete(e.pointerId);
            if (pointers.current.size < 2) pinch.current = null;
          }}
          onPointerCancel={(e) => {
            pointers.current.delete(e.pointerId);
            pinch.current = null;
          }}
          onWheel={(e) => {
            setOrigin(at(e.clientX, e.clientY));
            setScale((s) => Math.min(MAX, Math.max(1, s * (e.deltaY < 0 ? 1.2 : 1 / 1.2))));
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt={alt}
            draggable={false}
            className={`max-h-full max-w-full select-none object-contain transition-transform duration-150 ${scale > 1 ? "cursor-zoom-out" : "cursor-zoom-in"}`}
            style={{ transform: `scale(${scale})`, transformOrigin: `${origin.x}% ${origin.y}%` }}
            onPointerDown={() => (dragged.current = false)}
            onPointerMove={(e) => {
              // Zoomed in: the spot under the mouse or finger is what you see magnified.
              if (scale > 1 && (e.pointerType === "mouse" || e.buttons)) {
                dragged.current = true;
                setOrigin(at(e.clientX, e.clientY));
              }
            }}
            onClick={(e) => {
              // The tap that ends a pinch is not a tap on the photo.
              if (skipClick.current) {
                skipClick.current = false;
                return;
              }
              if (scale > 1) {
                if (!dragged.current || e.detail > 1) setScale(1);
                dragged.current = false;
                return;
              }
              setOrigin(at(e.clientX, e.clientY));
              setScale(ZOOM);
            }}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Any link-like text or tile that opens an attachment in the popup instead of a new tab. */
export function AttachmentButton({
  src,
  alt,
  kind = "image",
  className,
  children,
  testid,
  ariaLabel,
}: {
  src: string;
  alt: string;
  kind?: AttachmentKind;
  className?: string;
  children: React.ReactNode;
  testid?: string;
  ariaLabel?: string;
}) {
  const { open, show, close } = useAttachmentPopup();
  return (
    <>
      <button type="button" onClick={show} className={className} data-testid={testid} aria-label={ariaLabel}>
        {children}
      </button>
      {open && <AttachmentViewer src={src} alt={alt} kind={kind} onClose={close} />}
    </>
  );
}

/** A list row downloads a small copy of the photo (the photo's own address with ?w=240); the magnifier opens the full one. */
const thumbSrc = (src: string) => (src.startsWith("/") && !src.includes("?") ? `${src}?w=240` : src);

/** A small photo (list rows) that opens the magnifier with one tap. */
export function PhotoThumb({ src, alt, className = "h-12 w-12" }: { src: string; alt: string; className?: string }) {
  const t = useT();
  const { open, show, close } = useAttachmentPopup();
  return (
    <>
      <button type="button" onClick={show} className={`shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-line bg-canvas ${className}`} aria-label={t("tapToEnlarge")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumbSrc(src)} alt={alt} loading="lazy" decoding="async" className="h-full w-full object-cover" />
      </button>
      {open && <AttachmentViewer src={src} alt={alt} onClose={close} />}
    </>
  );
}

/** A large photo (expense page) shown in full, which also opens the magnifier in the same tab. */
export function PhotoLarge({ src, alt }: { src: string; alt: string }) {
  const t = useT();
  const { open, show, close } = useAttachmentPopup();
  return (
    <>
      <button type="button" onClick={show} className="block w-full cursor-zoom-in" aria-label={t("tapToEnlarge")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="mx-auto max-h-[80vh] w-full rounded-lg border border-line object-contain" />
      </button>
      <button type="button" onClick={show} className="mt-2 text-sm text-brand-600 underline">
        <AppIcon name="search" className="h-4 w-4" /> {t("magnify")}
      </button>
      {open && <AttachmentViewer src={src} alt={alt} onClose={close} />}
    </>
  );
}


/**
 * A link to a picture or PDF (a receipt, a payment screenshot) that opens in a popup on the same page. The popup has a cross,
 * and the phone's Back button also closes it, so the person is never left on a bare picture with no way back (as happens in an
 * installed app or WhatsApp's own browser). Without scripting, or with a middle click, it is an ordinary link.
 */
export function ViewerLink({ src, alt, label, className, testid, kind = "image" }: { src: string; alt: string; label: ReactNode; className?: string; testid?: string; kind?: AttachmentKind }) {
  const { open, show, close } = useAttachmentPopup();
  return (
    <>
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className={className}
        data-testid={testid}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          show();
        }}
      >
        {label}
      </a>
      {open && <AttachmentViewer src={src} alt={alt} kind={kind} onClose={close} />}
    </>
  );
}
