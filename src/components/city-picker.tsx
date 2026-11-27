"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { findCities, isKnownCity } from "@/lib/cities";
import { useT } from "@/lib/i18n/client";

/**
 * A city box you can search: tap it, type a few letters (Bangalore finds Bengaluru), tap the city. A city that is not in the list can still be
 * used: type it and tap "Use ...". The chosen city goes into a form field called `name`.
 */
export function CityPicker({ name = "city", defaultValue = "", placeholder }: { name?: string; defaultValue?: string; placeholder?: string }) {
  const t = useT();
  const [value, setValue] = useState(defaultValue);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const matches = useMemo(() => findCities(q), [q]);
  const typed = q.trim();
  const canUseTyped = typed.length >= 2 && !isKnownCity(typed);
  const options: { value: string; label: string; sub?: string }[] = [
    ...matches.map((c) => ({ value: c.name, label: c.name, sub: c.state })),
    ...(canUseTyped ? [{ value: typed.replace(/\s+/g, " ").slice(0, 60), label: t("cityUse", { q: typed }) }] : []),
  ];

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const pick = (v: string) => {
    setValue(v);
    setOpen(false);
    setQ("");
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return setOpen(false);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never save the property form from the search box
      if (options[active]) pick(options[active].value);
    }
  };

  return (
    <div ref={box} className="relative">
      <input type="hidden" name={name} value={value} />
      <button type="button" className="input flex items-center justify-between gap-2 text-left" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="city-picker">
        <span className={`truncate ${value ? "" : "text-muted"}`}>{value || placeholder || t("citySearch")}</span>
        <span aria-hidden className="text-muted">▾</span>
      </button>
      {open && (
        <div className="fixed inset-x-3 top-16 z-[60] rounded-xl border border-line bg-white p-2 shadow-xl sm:absolute sm:inset-x-auto sm:top-auto sm:left-0 sm:z-20 sm:mt-1 sm:w-full sm:shadow-lg">
          <div className="flex gap-2">
            <input
              ref={search}
              className="input"
              type="search"
              value={q}
              placeholder={t("citySearch")}
              aria-controls={listId}
              data-testid="city-search"
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
            <button type="button" className="btn-secondary shrink-0 px-3 sm:hidden" aria-label={t("close")} onClick={() => setOpen(false)}>
              ✕
            </button>
          </div>
          <div id={listId} role="listbox" className="mt-2 max-h-[50vh] overflow-y-auto sm:max-h-64">
            {options.length === 0 && <p className="px-2 py-3 text-sm text-muted">{t("cityNone")}</p>}
            {options.map((o, i) => (
              <button
                key={o.value + i}
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={`flex w-full items-baseline justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-base ${i === active ? "bg-brand-50" : ""} ${o.value === value ? "font-semibold text-brand-700" : "text-brand-900"} hover:bg-brand-50`}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(o.value)}
              >
                <span>{o.label}</span>
                {o.sub && <span className="text-xs text-muted">{o.sub}</span>}
              </button>
            ))}
          </div>
          {value && (
            <button type="button" className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-brand-50" onClick={() => pick("")}>
              {t("cityClear")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
