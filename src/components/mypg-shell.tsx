"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { LogoMark } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";

export type MyPgSection = {
  id: string;
  title: string;
  /** One short line under the title: the answer without opening it. */
  status: string;
  icon: ReactNode;
  /** Something the tenant must do: the yellow dot stays until it is done. */
  needs?: boolean;
  /** Not usable yet (waiting for the manager to confirm): the tile is grey but can still be opened to read why. */
  locked?: boolean;
  /** When this flow last changed (ms): the dot shows if that is newer than the last time they opened it. */
  stamp?: number;
  body: ReactNode;
};

const WEEK = 7 * 24 * 3600 * 1000;

/**
 * The tenant's page as tiles: one tile per flow, each opening as its own screen. A short logo animation plays first,
 * on the web app's own background, then fades into the tiles.
 */
export function MyPgShell({
  token,
  sections,
  top,
  header,
  backLabel,
}: {
  token: string;
  sections: MyPgSection[];
  top: ReactNode;
  header: ReactNode;
  backLabel: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const [splash, setSplash] = useState(true);
  const key = `mypg-seen-${token.slice(0, 12)}`;

  // The browser's Back button closes an open screen: the open flow lives in the address (#pay, #receipts ...).
  const ids = useRef<string[]>([]);
  ids.current = sections.map((s) => s.id);
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(location.hash.replace(/^#/, ""));
      setOpen(ids.current.includes(h) ? h : null);
    };
    read();
    addEventListener("hashchange", read);
    addEventListener("popstate", read);
    return () => {
      removeEventListener("hashchange", read);
      removeEventListener("popstate", read);
    };
  }, []);

  // When the page is refreshed in place after a payment, the open screen stays open: the address is put back if the refresh dropped it,
  // so the tenant sees the new balance and can pay the rest without going back and returning to the Pay screen.
  useEffect(() => {
    if (!open) return;
    if (!sections.some((s) => s.id === open)) setOpen(null);
    else if (decodeURIComponent(location.hash.replace(/^#/, "")) !== open)
      history.replaceState(history.state, "", `#${encodeURIComponent(open)}`);
  }, [sections, open]);

  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(key) ?? "{}"));
      if (sessionStorage.getItem("mypg-splash")) setSplash(false);
      else sessionStorage.setItem("mypg-splash", "1");
    } catch {
      /* private mode: the animation just plays every time */
    }
  }, [key]);

  const markSeen = useCallback(
    (id: string) => {
      setSeen((prev) => {
        const next = { ...prev, [id]: Date.now() };
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [key],
  );

  // Opening a tile adds one history entry, marked as ours (`nvTile`). Back from the screen goes to the page before that entry, the tile list, as long as
  // the screen was opened from the tiles. If it was opened straight from a link (WhatsApp, a bookmark: .../pay/abc#pay) there is no tile list behind it,
  // and the browser's Back would leave My PG, so the screen is just closed in place instead.
  const show = (id: string) => {
    markSeen(id);
    history.pushState({ ...(history.state ?? {}), nvTile: id }, "", `#${encodeURIComponent(id)}`);
    setOpen(id);
    scrollTo(0, 0);
  };
  const close = () => {
    if ((history.state as { nvTile?: unknown } | null)?.nvTile) {
      history.back();
    } else {
      history.replaceState(history.state, "", location.pathname + location.search);
      setOpen(null);
      scrollTo(0, 0);
    }
  };
  const dot = (s: MyPgSection) =>
    !!s.needs || (!!s.stamp && s.stamp > (seen[s.id] ?? Date.now() - WEEK));
  const current = sections.find((s) => s.id === open);

  return (
    <main data-mypg="">
      {splash && (
        <div
          className="mypg-splash"
          aria-hidden="true"
          data-testid="mypg-splash"
          onAnimationEnd={(e) =>
            e.target === e.currentTarget && setSplash(false)
          }
        >
          <LogoMark className="mypg-splash-logo h-28 w-28" />
          <span className="mypg-splash-word">neravu</span>
        </div>
      )}
      {/* Always on top, on every screen, and it stays put while the page scrolls. */}
      <header
        className="sticky top-16 z-30 -mx-4 mb-4 flex items-center gap-3 border-b border-line/70 bg-canvas/90 px-4 py-2.5 backdrop-blur"
        data-testid="mypg-header"
      >
        <div className="min-w-0 flex-1">{header}</div>
        <ThemeToggle />
      </header>
      {current ? (
        <div data-testid={`screen-${current.id}`}>
          <div className="mb-4 flex items-center gap-3">
            <button
              type="button"
              onClick={close}
              className="btn-secondary btn-sm"
              data-testid="screen-back"
            >
              ← {backLabel}
            </button>
            <h2 className="text-lg font-bold text-brand-900">
              {current.title}
            </h2>
          </div>
        </div>
      ) : (
        top
      )}
      {!current && (
        <div className="mt-4 grid grid-cols-2 gap-3" data-testid="mypg-tiles">
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => show(s.id)}
              data-testid={`tile-${s.id}`}
              className={`relative flex min-h-32 flex-col items-start justify-between gap-4 rounded-3xl border border-line/80 p-4 text-left shadow-[0_1px_2px_rgba(12,31,58,0.04),0_8px_20px_-12px_rgba(12,31,58,0.18)] transition duration-150 active:scale-[.97] ${s.locked ? "bg-canvas opacity-60 grayscale" : "bg-white"}`}
            >
              {dot(s) && (
                <span
                  data-testid={`dot-${s.id}`}
                  role="img"
                  aria-label="!"
                  className="absolute top-3.5 right-3.5 h-3.5 w-3.5 rounded-full bg-[#facc15] shadow-[0_0_0_4px_rgba(250,204,21,0.25)] ring-2 ring-white"
                />
              )}
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eef2f8] text-[#183b68] ring-1 ring-[#d6e0ee]/70">
                {s.icon}
              </span>
              <span>
                <span className="block text-base font-bold text-brand-900">
                  {s.title}
                </span>
                <span className="block text-sm text-muted">{s.status}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {sections.map((s) => (
        <div
          key={s.id}
          hidden={open !== s.id}
          data-testid={`panel-${s.id}`}
          className="mt-0"
        >
          {s.body}
        </div>
      ))}
    </main>
  );
}
