"use client";

import { useEffect, useState } from "react";

const EVENT = "neravu:toast";

/** Show a short message at the bottom of the screen for a few seconds. It lives above the page, so it stays when the row or form that caused it is gone. */
export function toast(message: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

/** Mounted once in the app layout. */
export function Toaster() {
  const [msgs, setMsgs] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const text = String((e as CustomEvent).detail ?? "");
      if (!text) return;
      const id = ++n;
      setMsgs((m) => [...m.slice(-2), { id, text }]);
      setTimeout(() => setMsgs((m) => m.filter((x) => x.id !== id)), 7000);
    };
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  if (!msgs.length) return null;
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {msgs.map((m) => (
        <p key={m.id} role="status" data-testid="toast" className="pointer-events-auto max-w-md rounded-xl bg-brand-900 px-4 py-3 text-sm font-medium text-white shadow-lg">
          {m.text}
        </p>
      ))}
    </div>
  );
}
