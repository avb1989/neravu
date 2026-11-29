"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A tap always answers. Two things happen the moment a link is tapped: it shows pressed (the CSS in globals.css), and a thin bar runs along the top of the
 * screen until the next page has arrived. The bar needs no changes to any link: it listens for taps on links that go to another page of the app.
 * It also switches on the pressed look on iPhones, which only show it when the page listens for touches.
 */
export function TapFeedback() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [busy, setBusy] = useState(false);
  const stop = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The next page has arrived: the bar finishes.
  useEffect(() => {
    setBusy(false);
    if (stop.current) clearTimeout(stop.current);
  }, [path, search]);

  useEffect(() => {
    const touch = () => {};
    document.addEventListener("touchstart", touch, { passive: true });
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // the same page, or only a #section
      setBusy(true);
      if (stop.current) clearTimeout(stop.current);
      stop.current = setTimeout(() => setBusy(false), 12_000); // never leave the bar running if the page does not change
    };
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("touchstart", touch);
      document.removeEventListener("click", click, true);
    };
  }, []);

  return busy ? <div className="tap-bar" aria-hidden="true" data-testid="tap-bar" /> : null;
}
