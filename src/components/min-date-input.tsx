"use client";

import { useState } from "react";

type Props = {
  name: string;
  /** Earliest day that can be chosen, yyyy-mm-dd. Earlier days are greyed out and cannot be picked. Leave empty for no limit. */
  min?: string;
  defaultValue: string;
  /** BCP 47 locale for month and weekday names */
  locale: string;
  testId?: string;
  /** Screen-reader names for the month arrows */
  prevLabel: string;
  nextLabel: string;
};

const pad = (n: number) => String(n).padStart(2, "0");
const key = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * A small month calendar for a date that has an earliest day. Days before it are greyed out and do nothing when tapped,
 * on every phone and browser (the browser's own date box lets some of them be typed in). The server still checks the date.
 */
export function MinDateInput({ name, min, defaultValue, locale, testId, prevLabel, nextLabel }: Props) {
  const [value, setValue] = useState(defaultValue);
  const start = (value || min || defaultValue).split("-").map(Number);
  const [view, setView] = useState({ y: start[0], m: start[1] - 1 });
  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = (first.getUTCDay() + 6) % 7; // week starts on Monday
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  const wd = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const heads = Array.from({ length: 7 }, (_, i) => wd.format(new Date(Date.UTC(2024, 0, 1 + i))));
  const minMonth = min ? min.slice(0, 7) : "";
  const canBack = !minMonth || key(view.y, view.m, 1).slice(0, 7) > minMonth;
  const go = (delta: number) => {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };

  return (
    <div className="rounded-xl border border-line p-2" data-testid={testId}>
      <input type="hidden" name={name} value={value} required />
      <div className="mb-1 flex items-center justify-between">
        <button type="button" onClick={() => go(-1)} disabled={!canBack} aria-label={prevLabel} className="h-10 w-10 rounded-lg text-lg disabled:opacity-30">‹</button>
        <span className="text-sm font-medium">{month}</span>
        <button type="button" onClick={() => go(1)} aria-label={nextLabel} className="h-10 w-10 rounded-lg text-lg">›</button>
      </div>
      <div className="grid grid-cols-7 text-center text-xs text-muted">
        {heads.map((h, i) => <span key={i} className="py-1">{h}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const k = key(view.y, view.m, i + 1);
          const off = !!min && k < min;
          const on = k === value;
          return (
            <button
              key={k}
              type="button"
              disabled={off}
              aria-pressed={on}
              data-date={k}
              onClick={() => setValue(k)}
              className={`mx-auto h-10 w-10 rounded-full text-sm ${on ? "bg-brand-600 font-semibold text-white" : off ? "cursor-not-allowed text-muted opacity-35" : "hover:bg-black/5"}`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}
