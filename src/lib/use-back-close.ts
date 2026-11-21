"use client";

import { useEffect, useRef } from "react";

/**
 * On a phone the Back button (or the Back swipe) should close an open sheet or popup, not leave the page.
 * While `open` is true one history entry is added; Back removes it and calls `onClose`. When the sheet is closed another way
 * (the × button, a save) that entry is removed again, but only if it is still the current one, so a sheet that closes because
 * the page moved on never takes the tenant back a page.
 */
export function useBackToClose(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const id = Math.random().toString(36).slice(2);
    history.pushState({ neravuSheet: id }, "", location.href);
    let byBack = false;
    const onPop = () => {
      byBack = true;
      close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!byBack && (history.state as { neravuSheet?: string } | null)?.neravuSheet === id) history.back();
    };
  }, [open]);
}
