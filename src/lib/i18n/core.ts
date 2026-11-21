// The parts of i18n that need no message catalogue: language names, cookie, locale, and how a string is filled in.
// Browser code imports this (never "./index" or "./messages"), so the big catalogue stays out of the page's JavaScript.
import type { MsgKey } from "./messages";

export const LANGS = [
  { code: "en", label: "English", short: "EN" },
  { code: "kn", label: "ಕನ್ನಡ", short: "ಕ" },
  { code: "te", label: "తెలుగు", short: "తె" },
  { code: "hi", label: "हिन्दी", short: "हि" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const DEFAULT_LANG: Lang = "en";
export const LANG_COOKIE = "neravu_lang";

export const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);
export const asLang = (v: unknown): Lang => (isLang(v) ? v : DEFAULT_LANG);

/** BCP-47 locale used for dates and speech recognition. */
export const localeFor = (lang: Lang) => ({ en: "en-IN", kn: "kn-IN", te: "te-IN", hi: "hi-IN" })[lang];

export type TVars = Record<string, string | number>;
export type TFn = (key: MsgKey, vars?: TVars) => string;

// Dynamic complaint statuses can be introduced by the maintenance workflow. Keep these
// readable even when a translation entry has not yet been added to the message catalogue.
const FALLBACK_LABELS: Record<string, string> = {
  cmp_OPEN: "Open",
  cmp_ACKNOWLEDGED: "Acknowledged",
  cmp_ASSIGNED: "Assigned",
  cmp_SCHEDULED: "Scheduled",
  cmp_IN_PROGRESS: "In progress",
  cmp_ON_HOLD: "On hold",
  cmp_COMPLETED: "Completed",
  cmp_RESOLVED: "Resolved",
  cmp_REOPENED: "Reopened",
};

/** What to show for a key that has no text at all. */
export const labelFallback = (key: string): string => FALLBACK_LABELS[key] ?? key.replace(/^cmp_/, "").replace(/_/g, " ").toLowerCase();

/** Put {name}-style values into a string. */
export const interpolate = (s: string, vars?: TVars): string => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : s);

/** A translate function over one language's plain dictionary (key to text, English already filled in where a translation is missing). */
export const makeTFromDict = (dict: Record<string, string>): TFn => (key, vars) => interpolate(dict[key] || labelFallback(String(key)), vars);
