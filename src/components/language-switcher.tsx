"use client";

import { useTransition } from "react";
import { setLanguage } from "@/app/actions/prefs";
import { LANGS } from "@/lib/i18n/core";
import { useI18n } from "@/lib/i18n/client";
import { SheetButton, useSheet } from "@/components/sheet";

/**
 * Big buttons so anyone can find their language, each shown in its own script. `grid` puts them in two
 * rows, for narrow places like the sidebar.
 */
export function LanguageSwitcher({ className = "", grid = false }: { className?: string; grid?: boolean }) {
  const { lang, t } = useI18n();
  const [pending, start] = useTransition();
  const sheet = useSheet();
  return (
    <div className={`${grid ? "grid grid-cols-2 gap-1" : "inline-flex max-w-full flex-wrap"} rounded-xl bg-white p-1 ring-1 ring-line ${className}`} role="group" aria-label={t("language")}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          disabled={pending}
          aria-pressed={lang === l.code}
          onClick={() =>
            start(async () => {
              await setLanguage(l.code);
              sheet?.close();
            })
          }
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition ${
            lang === l.code ? "bg-brand-600 text-white" : "text-muted hover:text-ink"
          }`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

/** The phone header's language control: one small button showing the current language; tapping it lists all four. */
export function LanguageButton() {
  const { lang, t } = useI18n();
  const cur = LANGS.find((l) => l.code === lang);
  return (
    <SheetButton
      label={
        <>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
          </svg>
          <span className="sr-only">{t("appLanguage")}{cur ? `: ${cur.label}` : ""}</span>
          <span className="hidden @min-[20rem]:inline" aria-hidden="true">{cur?.label}</span>
        </>
      }
      title={t("appLanguage")}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-sm font-semibold text-brand-900 ring-1 ring-line"
      testid="lang-button"
    >
      <LanguageSwitcher grid className="w-full" />
    </SheetButton>
  );
}
