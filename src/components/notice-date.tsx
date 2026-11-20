"use client";

import { useState } from "react";
import { MinDateInput } from "./min-date-input";

type Props = {
  name: string;
  /** Earliest date allowed within the notice period, yyyy-mm-dd */
  min: string;
  defaultValue: string;
  hint: string;
  earlierLabel: string;
  whyLabel: string;
  earlierHint: string;
  locale: string;
  prevLabel: string;
  nextLabel: string;
};

/**
 * A move-out date that cannot be earlier than the notice period, unless "leave earlier" is ticked and a reason is written
 * (the server checks this again, keeps the reason, and tells the owner on WhatsApp).
 */
export function NoticeDate({ name, min, defaultValue, hint, earlierLabel, whyLabel, earlierHint, locale, prevLabel, nextLabel }: Props) {
  const [early, setEarly] = useState(false);
  return (
    <div className="space-y-3">
      <MinDateInput key={early ? "free" : "limited"} name={name} min={early ? undefined : min} defaultValue={early ? (defaultValue) : defaultValue} locale={locale} prevLabel={prevLabel} nextLabel={nextLabel} testId="notice-date" />
      <p className="text-xs text-muted" data-testid="notice-earliest">{hint}</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="early" checked={early} onChange={(e) => setEarly(e.target.checked)} className="mt-0.5 h-5 w-5" data-testid="notice-early" />
        <span>{earlierLabel}</span>
      </label>
      {early && (
        <div className="space-y-1">
          <label className="block text-sm font-medium">{whyLabel}</label>
          <textarea name="earlyReason" className="input" rows={2} maxLength={300} required minLength={3} data-testid="notice-reason" />
          <p className="text-xs text-muted">{earlierHint}</p>
        </div>
      )}
    </div>
  );
}
