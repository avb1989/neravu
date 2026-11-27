"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { nextNavIdx } from "@/lib/nav-history";

/**
 * Writes down where each in-app page is in the trail (see nav-history.ts), so every Back button can tell whether there is an app page behind
 * the current one. Draws nothing. Sits once in the app layout (in a Suspense, because it reads the address).
 */
export function NavTracker() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const last = useRef<number | null>(null);
  useEffect(() => {
    const state = (window.history.state ?? {}) as Record<string, unknown>;
    const idx = nextNavIdx(state.nvIdx, last.current);
    if (state.nvIdx !== idx) window.history.replaceState({ ...state, nvIdx: idx }, "");
    last.current = idx;
  }, [path, search]);
  return null;
}
