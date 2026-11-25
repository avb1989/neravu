"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { dismissTip } from "@/app/actions/tips";
import { makeShareImage, type ShareImage } from "./share-image";

export type DeckCard = {
  id: string;
  kind: "in" | "out";
  typeLabel: string;
  head: string;
  amount: string;
  amountLabel: string;
  ahead?: string;
  level: "BIG" | "MEDIUM" | "SMALL";
  levelLabel: string;
  factors: { icon: string; label: string; n: number; note: string }[];
  sureN: number;
  sureLabel: string;
  sureNote: string;
  action: string;
  shareUrl: string;
  /** When set, Share sends a picture card with this caption (if the phone can share files), else the text link. */
  image?: ShareImage;
  caption?: string;
};
export type DeckText = { howBig: string; notNow: string; share: string; swipe: string; count: string };

const LEVEL = { BIG: { bg: "bg-red-700", pill: "text-white", fg: "text-red-700", box: "bg-red-700" }, MEDIUM: { bg: "bg-marigold-500", pill: "text-brand-900", fg: "text-marigold-700", box: "bg-marigold-500" }, SMALL: { bg: "bg-brand-500", pill: "text-white", fg: "text-brand-600", box: "bg-brand-500" } } as const;

/** One tip per screen. Swipe sideways to see the next one; the dots and the counter follow. */
export function TipsDeck({ cards, text }: { cards: DeckCard[]; text: DeckText }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(cards);
  const [at, setAt] = useState(0);
  const [, start] = useTransition();

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 12 : el.clientWidth;
      setAt(Math.min(shown.length - 1, Math.max(0, Math.round(el.scrollLeft / w))));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [shown.length]);

  function notNow(id: string) {
    setShown((s) => s.filter((c) => c.id !== id));
    start(() => {
      void dismissTip(id);
    });
  }
  async function share(c: DeckCard) {
    try {
      if (c.image && typeof navigator !== "undefined" && "canShare" in navigator) {
        const blob = await makeShareImage(c.image);
        if (blob) {
          const file = new File([blob], "neravu-tip.png", { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text: c.caption });
            return;
          }
        }
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return; // the owner closed the share sheet
    }
    window.open(c.shareUrl, "_blank", "noopener");
  }
  if (!shown.length) return null;

  return (
    <div data-testid="tips-deck">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5" aria-hidden>
          {shown.map((c, i) => (
            <span key={c.id} className={`h-2 rounded-full transition-all ${i === at ? "w-6 bg-brand-900" : "w-2 bg-line"}`} />
          ))}
        </div>
        <span className="text-sm font-semibold text-muted" data-testid="tips-count">{text.count.replace("{n}", String(at + 1)).replace("{total}", String(shown.length))}</span>
      </div>
      <div ref={scroller} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {shown.map((c) => {
          const lv = LEVEL[c.level];
          return (
            <article
              key={c.id}
              className={`card flex h-[calc(100dvh-8rem)] min-h-[28rem] w-[88%] max-w-md shrink-0 snap-center flex-col gap-1 overflow-y-auto p-3 sm:w-[26rem] lg:h-auto`}
              data-testid="tip-card"
              data-level={c.level}
              data-kind={c.kind}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold text-white ${c.kind === "in" ? "bg-emerald-700" : "bg-indigo-700"}`}>
                  <span aria-hidden>{c.kind === "in" ? "▲" : "▼"}</span> {c.typeLabel}
                </span>
              </div>
              <h2 className="text-[1.05rem] leading-snug font-extrabold text-brand-900">{c.head}</h2>
              <div>
                <p className={`text-[1.7rem] leading-none font-black ${c.kind === "in" ? "text-emerald-700" : "text-indigo-700"}`}>{c.amount}</p>
                <p className="mt-1 text-xs font-medium text-muted">{c.amountLabel}</p>
                {c.ahead && <p className="mt-1 text-xs font-bold text-brand-800" data-testid="tip-ahead">{c.ahead}</p>}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold tracking-wide text-muted">{text.howBig}</span>
                <span className={`rounded-full px-3 py-0.5 text-sm font-black ${lv.pill} ${lv.bg}`}>{c.levelLabel}</span>
              </div>
              <ul className="rounded-xl bg-canvas px-2.5 py-0.5" data-testid="tip-factors">
                {c.factors.map((f) => (
                  <li key={f.label} className="border-b border-line py-0.5 last:border-0">
                    <div className="flex items-center gap-2 text-[13px]">
                      <span className="w-4 text-center" aria-hidden>{f.icon}</span>
                      <span className="flex-1 font-bold text-brand-900">{f.label}</span>
                      <span className="flex shrink-0 gap-0.5" aria-hidden>
                        {[0, 1, 2, 3].map((i) => (
                          <i key={i} className={`block h-2 w-5 rounded-sm ${i < f.n ? lv.box : "bg-line"}`} />
                        ))}
                      </span>
                    </div>
                    <p className="pl-6 text-[11px] leading-tight text-muted">{f.note}</p>
                  </li>
                ))}
                <li className="py-0.5">
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="w-4 text-center" aria-hidden>🔍</span>
                    <span className="flex-1 font-bold text-brand-900">{c.sureLabel}</span>
                    <span className="flex shrink-0 gap-0.5" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <i key={i} className={`block h-2 w-[1.65rem] rounded-full ${i < c.sureN ? "bg-brand-900" : "bg-line"}`} />
                      ))}
                    </span>
                  </div>
                  <p className="pl-6 text-[11px] leading-tight text-muted">{c.sureNote}</p>
                </li>
              </ul>

              <div className="mt-auto flex flex-col gap-2">
                <p className={`rounded-lg border-l-4 bg-canvas px-3 py-1.5 text-[0.95rem] leading-snug font-extrabold text-brand-900 ${lv.fg.replace("text-", "border-")}`} data-testid="tip-action">
                  <span aria-hidden>👉</span> {c.action}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => notNow(c.id)} className="btn-secondary min-h-11 flex-1 justify-center" data-testid="tip-not-now">{text.notNow}</button>
                  <a href={c.shareUrl} target="_blank" rel="noreferrer" onClick={c.image ? (e) => { e.preventDefault(); void share(c); } : undefined} className="btn-wa min-h-11 flex-1 justify-center text-center" data-testid="tip-share">{text.share}</a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
