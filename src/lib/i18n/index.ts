import { messages, type MsgKey } from "./messages";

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

export function translate(lang: Lang, key: MsgKey, vars?: TVars): string {
  const entry = messages[key];
  const fallback = FALLBACK_LABELS[String(key)] ?? String(key).replace(/^cmp_/, "").replace(/_/g, " ").toLowerCase();
  const s = entry?.[lang] || entry?.en || fallback;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")) : s;
}

export const makeT = (lang: Lang): TFn => (key, vars) => translate(lang, key, vars);

export type { MsgKey };
