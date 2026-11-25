"use client";

import { useState, type ReactNode } from "react";

/** Tabs inside one place (a pop-up): every panel is rendered, only the chosen one is shown, so nothing needs to be scrolled to. */
export function TabPanels({ tabs, testid, initial }: { tabs: { id: string; label: string; body: ReactNode }[]; testid?: string; initial?: string }) {
  const [on, setOn] = useState(tabs.some((x) => x.id === initial) ? initial! : (tabs[0]?.id ?? ""));
  return (
    <div data-testid={testid}>
      <div role="tablist" className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            aria-selected={on === tb.id}
            onClick={() => setOn(tb.id)}
            data-testid={`tab-${tb.id}`}
            className={`rounded-lg px-3 py-2.5 text-sm font-bold ${on === tb.id ? "bg-brand-600 text-white shadow-sm" : "text-muted"}`}
          >
            {tb.label}
          </button>
        ))}
      </div>
      {tabs.map((tb) => (
        <div key={tb.id} role="tabpanel" hidden={on !== tb.id} className="mt-4">
          {tb.body}
        </div>
      ))}
    </div>
  );
}
