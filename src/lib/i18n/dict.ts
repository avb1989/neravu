import { messages } from "./messages";
import type { Lang } from "./core";

// One language's texts as a plain key-to-text object, English filled in where a translation is missing. This is what a phone
// downloads (once, then it is cached for a year under a version in the address), instead of all four languages inside the app code.
const dicts = new Map<Lang, Record<string, string>>();
const versions = new Map<Lang, string>();

export function dictFor(lang: Lang): Record<string, string> {
  let d = dicts.get(lang);
  if (!d) {
    d = {};
    for (const [key, entry] of Object.entries(messages)) {
      const text = (entry as Record<string, string>)[lang] || (entry as Record<string, string>).en;
      if (text) d[key] = text;
    }
    dicts.set(lang, d);
  }
  return d;
}

/** Changes whenever the texts of that language change, so a new deploy never serves an old cached dictionary. */
export function catalogVersion(lang: Lang): string {
  let v = versions.get(lang);
  if (!v) {
    const s = JSON.stringify(dictFor(lang));
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    v = (h >>> 0).toString(36);
    versions.set(lang, v);
  }
  return v;
}
