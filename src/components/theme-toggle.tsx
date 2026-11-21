"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";

const KEY = "mypg-theme";

/**
 * Dark mode for the tenant's My PG, on this phone only. It is chosen with this button and remembered; the page starts light.
 * The choice is a marker on the page (data-mypg-theme), set only while My PG is open, so no other page changes.
 */
export function ThemeToggle() {
  const t = useT();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try {
      const on = localStorage.getItem(KEY) === "dark";
      setDark(on);
    } catch {
      /* private mode: starts light */
    }
    return () => document.documentElement.removeAttribute("data-mypg-theme");
  }, []);
  useEffect(() => {
    if (dark) document.documentElement.setAttribute("data-mypg-theme", "dark");
    else document.documentElement.removeAttribute("data-mypg-theme");
  }, [dark]);
  const flip = () => {
    const next = !dark;
    setDark(next);
    try {
      localStorage.setItem(KEY, next ? "dark" : "light");
    } catch {
      /* ignore */
    }
  };
  const label = dark ? t("themeLight") : t("themeDark");
  return (
    <button type="button" onClick={flip} aria-label={label} title={label} aria-pressed={dark} data-testid="theme-toggle" className="grid h-11 w-11 flex-none place-items-center rounded-full border border-line bg-white text-ink">
      {dark ? (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
        </svg>
      )}
    </button>
  );
}
