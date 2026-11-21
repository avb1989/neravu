"use client";

import { Suspense, createContext, use, useMemo, useContext, type ReactNode } from "react";
import { makeTFromDict, type Lang, type TFn } from "./core";

type Dict = Record<string, string>;

// The texts of the page's language are fetched as one small cached file instead of being bundled for all four languages.
// The page's HTML already holds the words (the server drew it), so it shows at once; only the buttons wait for this file.
const loads = new Map<string, Promise<Dict>>();

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchDict(lang: Lang, version: string): Promise<Dict> {
  // A weak connection fails now and then: keep trying, a little slower each time. Showing the page with the wrong words is worse
  // than showing it a little later, and the server's own drawing of it stays on screen meanwhile.
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`/i18n/${lang}?v=${version}`);
      if (res.ok) {
        const d = (await res.json()) as Dict;
        if (d && typeof d === "object") return d;
      }
    } catch {
      /* offline or dropped: wait and try again */
    }
    if (attempt === 3) {
      // The small file would not come: try the full catalogue as a separate chunk (large, so only as a second way).
      try {
        return (await import("./dict")).dictFor(lang);
      } catch {
        /* still no connection */
      }
    }
    await wait(Math.min(800 * 2 ** attempt, 10_000));
  }
}

const resolved = new Map<string, Dict>();

/** The texts if they are already here: handed over by the server while it draws the page, or fetched earlier. */
function peek(lang: Lang, version: string): Dict | undefined {
  const key = `${lang}:${version}`;
  const known = resolved.get(key) ?? (globalThis as { __nvDicts?: Record<string, Dict> }).__nvDicts?.[lang];
  if (known) resolved.set(key, known);
  return known;
}

function load(lang: Lang, version: string): Promise<Dict> {
  const key = `${lang}:${version}`;
  let p = loads.get(key);
  if (!p) {
    // On the server (if it was not handed over) the texts come from the catalogue; in the browser from the cached file.
    p = (typeof window === "undefined" ? import("./dict").then((m) => m.dictFor(lang)) : fetchDict(lang, version)).then((d) => {
      resolved.set(key, d);
      return d;
    });
    loads.set(key, p);
  }
  return p;
}

const Ctx = createContext<{ lang: Lang; t: TFn }>({ lang: "en", t: makeTFromDict({}) });

function Inner({ lang, version, children }: { lang: Lang; version: string; children: ReactNode }) {
  const dict = peek(lang, version) ?? use(load(lang, version));
  const value = useMemo(() => ({ lang, t: makeTFromDict(dict) }), [lang, dict]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * The boundary lets the page (already drawn by the server) stay on screen while the texts download, then become interactive.
 * Without it the browser would wait for the texts before doing anything with the page.
 */
export function I18nProvider({ lang, version, children }: { lang: Lang; version: string; children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Inner lang={lang} version={version}>
        {children}
      </Inner>
    </Suspense>
  );
}

export const useI18n = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
