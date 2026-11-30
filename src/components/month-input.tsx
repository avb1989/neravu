"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";

/**
 * The month in the middle of the month switcher: tap it and the phone's own year-and-month picker opens (no day to choose). The chosen month goes into
 * `?month=YYYY-MM`, and every other thing in the address (the filters) stays. A browser that has no month picker gets a small box to type 2026-05 in.
 */
export function MonthInput({ base, month, label }: { base: string; month: string; label: string }) {
  const t = useT();
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [native, setNative] = useState(true);
  const sep = base.includes("?") ? "&" : "?";
  const go = (v: string) => {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v !== month) router.push(`${base}${sep}month=${v}`);
  };
  useEffect(() => {
    const probe = document.createElement("input");
    probe.type = "month";
    setNative(probe.type === "month");
  }, []);
  const year = new Date().getUTCFullYear();
  if (!native) {
    return (
      <input
        className="min-w-0 flex-1 bg-transparent px-1 text-center text-sm font-semibold outline-none"
        defaultValue={month}
        inputMode="numeric"
        placeholder="2026-05"
        aria-label={t("pickMonth")}
        data-testid="month-text"
        onKeyDown={(e) => e.key === "Enter" && go(e.currentTarget.value.trim())}
        onBlur={(e) => go(e.currentTarget.value.trim())}
      />
    );
  }
  return (
    <span className="relative min-w-0 flex-1">
      <button
        type="button"
        className="w-full min-w-0 truncate px-1 py-2 text-center text-sm font-semibold hover:text-brand-700"
        aria-label={t("pickMonth")}
        data-testid="month-open"
        onClick={() => (ref.current?.showPicker ? ref.current.showPicker() : ref.current?.focus())}
      >
        {label} <span aria-hidden className="text-muted">▾</span>
      </button>
      <input ref={ref} type="month" value={month} min="2018-01" max={`${year + 1}-12`} onChange={(e) => go(e.target.value)} className="pointer-events-none absolute inset-x-0 bottom-0 h-0 w-full opacity-0" tabIndex={-1} aria-hidden data-testid="month-native" />
    </span>
  );
}
