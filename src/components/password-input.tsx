"use client";

import { useState, type InputHTMLAttributes } from "react";
import { useT } from "@/lib/i18n/client";

/**
 * A password box with the usual eye button at its right end: tap it to see what was typed, tap again to hide it. The box keeps every normal input
 * attribute (name, autoComplete, minLength, required...). `showLabel` and `hideLabel` are for pages that are not translated (the admin sign-in).
 */
export function PasswordInput({ className = "input", showLabel, hideLabel, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { showLabel?: string; hideLabel?: string }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const label = shown ? (hideLabel ?? t("pwHide")) : (showLabel ?? t("pwShow"));
  return (
    <span className="relative block">
      <input {...rest} type={shown ? "text" : "password"} className={`${className} pr-12`} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={label}
        aria-pressed={shown}
        title={label}
        data-testid="password-eye"
        className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted hover:text-brand-700"
      >
        {shown ? (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 18" />
            <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c5 0 8.6 3.6 10 7-.5 1.2-1.3 2.4-2.4 3.5M6.3 6.4C4.4 7.7 3 9.7 2 12c1.4 3.4 5 7 10 7 1.6 0 3-.4 4.3-1" />
            <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12c1.4-3.4 5-7 10-7s8.6 3.6 10 7c-1.4 3.4-5 7-10 7S3.4 15.4 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </span>
  );
}
