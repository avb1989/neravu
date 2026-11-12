"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/logo";

export type MyPgSection = {
  id: string;
  title: string;
  /** One short line under the title: the answer without opening it. */
  status: string;
  icon: ReactNode;
  /** Something the tenant must do: the yellow dot stays until it is done. */
  needs?: boolean;
  /** When this flow last changed (ms): the dot shows if that is newer than the last time they opened it. */
  stamp?: number;
  body: ReactNode;
};

const WEEK = 7 * 24 * 3600 * 1000;

/**
 * The tenant's page as tiles: one tile per flow, each opening as its own screen. A short logo animation plays first,
 * on the web app's own background, then fades into the tiles.
 */
export function MyPgShell({ token, sections, top, backLabel }: { token: string; sections: MyPgSection[]; top: ReactNode; backLabel: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, number>>({});
  const [splash, setSplash] = useState(true);
  const key = `mypg-seen-${token.slice(0, 12)}`;

  // The browser's Back button closes an open screen: the open flow lives in the address (#pay, #receipts ...).
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(location.hash.replace(/^#/, ""));
      setOpen(sections.some((s) => s.id === h) ? h : null);
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, [sections]);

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

  const show = (id: string) => {
    markSeen(id);
    location.hash = id;
    scrollTo(0, 0);
  };
  const close = () => {
    if (location.hash) history.back();
    else setOpen(null);
  };
  const dot = (s: MyPgSection) => !!s.needs || (!!s.stamp && s.stamp > (seen[s.id] ?? Date.now() - WEEK));
  const current = sections.find((s) => s.id === open);

  return (
    <>
      {splash && (
        <div className="mypg-splash" aria-hidden="true" data-testid="mypg-splash" onAnimationEnd={(e) => e.target === e.currentTarget && setSplash(false)}>
          <LogoMark className="mypg-splash-logo h-28 w-28" />
          <span className="mypg-splash-word">neravu</span>
        </div>
      )}
      {current ? (
        <div data-testid={`screen-${current.id}`}>
          <div className="mb-4 flex items-center gap-3">
            <button type="button" onClick={close} className="btn-secondary btn-sm" data-testid="screen-back">
              ← {backLabel}
            </button>
            <h2 className="text-lg font-bold text-brand-900">{current.title}</h2>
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
              className="relative flex min-h-32 flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-white p-4 text-left shadow-sm transition active:scale-[.98]"
            >
              {dot(s) && (
                <span data-testid={`dot-${s.id}`} role="img" aria-label="!" className="absolute top-3 right-3 h-3.5 w-3.5 rounded-full bg-[#facc15] ring-2 ring-white" />
              )}
              <span className="text-brand-700">{s.icon}</span>
              <span>
                <span className="block text-base font-bold text-brand-900">{s.title}</span>
                <span className="block text-sm text-muted">{s.status}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {sections.map((s) => (
        <div key={s.id} hidden={open !== s.id} data-testid={`panel-${s.id}`} className="mt-0">
          {s.body}
        </div>
      ))}
    </>
  );
}
