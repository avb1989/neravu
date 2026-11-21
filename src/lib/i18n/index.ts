import { messages, type MsgKey } from "./messages";
import { interpolate, labelFallback, type Lang, type TFn, type TVars } from "./core";

export {
  LANGS,
  DEFAULT_LANG,
  LANG_COOKIE,
  isLang,
  asLang,
  localeFor,
  labelFallback,
  interpolate,
  makeTFromDict,
} from "./core";
export type { Lang, TVars, TFn } from "./core";

export function translate(lang: Lang, key: MsgKey, vars?: TVars): string {
  const entry = messages[key];
  return interpolate(entry?.[lang] || entry?.en || labelFallback(String(key)), vars);
}

export const makeT = (lang: Lang): TFn => (key, vars) => translate(lang, key, vars);

export type { MsgKey };
