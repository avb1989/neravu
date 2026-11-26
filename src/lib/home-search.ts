/**
 * The brains of the search box on Home. Pure functions, so they can be tested: typing narrows the tiles, other pages and tenants as you go.
 * It forgives typing mistakes ("paymnt", "elecricity"), matches the start of any word, works in every script, and understands "who owes".
 */

/** Lower-case words: letters and digits in any script. */
export const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edit distance between two short strings (insert, delete, change, or swap two neighbours counts as one). */
export function distance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  if (!x.length) return y.length;
  if (!y.length) return x.length;
  let pp: number[] = [];
  let p = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const c = [i];
    for (let j = 1; j <= y.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c[j] = v;
    }
    pp = p;
    p = c;
  }
  return p[y.length];
}

/** How many typing mistakes a word of this length may have: none for short words, one for medium, two for long. */
const slack = (n: number) => (n >= 8 ? 2 : n >= 4 ? 1 : 0);

/**
 * How well one typed word matches a list of words: 3 it starts one of them, 2 it sits inside one (3+ letters),
 * 1 it is close to the start of one (a typing mistake), 0 no match.
 */
export function wordMatch(w: string, list: string[]): number {
  const n = [...w].length;
  // One letter is too little to guess from: it must be a whole word ("room 4 bed b").
  if (n === 1) return list.includes(w) ? 3 : 0;
  if (list.some((t) => t.startsWith(w))) return 3;
  if (n >= 3 && list.some((t) => t.includes(w))) return 2;
  const k = slack(n);
  if (k && list.some((t) => [-1, 0, 1].some((d) => [...t].length >= n + d && n + d > 0 && distance(w, [...t].slice(0, n + d).join("")) <= k))) return 1;
  return 0;
}

export type Searchable = { title: string; status?: string; keywords?: string };

/** How well a tile or page answers the query: every typed word must match; a word in the title counts most. 0 means it does not answer. */
export function score(item: Searchable, q: string): number {
  const qs = words(q);
  if (!qs.length) return 0;
  const title = words(item.title);
  const rest = words(`${item.status ?? ""} ${item.keywords ?? ""}`);
  let total = 0;
  for (const w of qs) {
    const t = wordMatch(w, title);
    const r = wordMatch(w, rest);
    const best = Math.max(t ? t + 1 : 0, r);
    if (!best) return 0;
    total += best;
  }
  return total;
}

const FILLER = new Set(["room", "rooms", "bed", "beds", "rm", "no", "number", "tenant", "tenants", "of", "for", "the"]);

export type Person = { id: string; name: string; phone: string; place: string; due?: number; dueLabel?: string };

/** Tenants that answer the query: by name (any word, even misspelt), room or bed, or part of the phone number. Best first. */
export function matchPeople(people: Person[], q: string, limit = 6): Person[] {
  const digits = q.replace(/\D/g, "");
  const typed = words(q);
  if (!typed.length) return [];
  const out: { p: Person; s: number }[] = [];
  for (const p of people) {
    const list = words(`${p.name} ${p.place}`);
    // Little words like "room" or "tenant" help a person ask, but are not on every record: they never stop a match.
    const qs = typed.filter((w) => !FILLER.has(w) || list.includes(w));
    if (!qs.length) continue;
    let total = 0;
    let ok = true;
    for (const w of qs) {
      // A number is matched inside the room and bed text, or as part of the phone.
      const m = /^\d+$/.test(w) && w.length >= 3 && p.phone.replace(/\D/g, "").includes(w) ? 3 : wordMatch(w, list);
      if (!m) {
        ok = false;
        break;
      }
      total += m;
    }
    if (!ok && digits.length >= 4 && p.phone.replace(/\D/g, "").includes(digits)) {
      ok = true;
      total = 3;
    }
    if (ok) out.push({ p, s: total });
  }
  return out.sort((a, b) => b.s - a.s || a.p.name.localeCompare(b.p.name)).slice(0, limit).map((x) => x.p);
}

/** "who owes", "unpaid", "late", "baki"… in any of the languages: the person wants the tenants who have dues. */
const DUES = "owe owes owing owed due dues unpaid pending late overdue outstanding balance defaulter defaulters baki baaki bakaya bakki ಬಾಕಿ ಬಾಕಿಯಿದೆ బాకీ బకాయి बाकी बकाया";
export function wantsDues(q: string): boolean {
  const list = words(DUES);
  return words(q).some((w) => (w.length >= 3 || /[^\x00-\x7f]/.test(w)) && wordMatch(w, list) >= 1 && list.some((d) => d.startsWith(w) || (w.length >= 4 && distance(w, d) <= 1)));
}

/** The tenants with dues, the ones who owe most first. */
export function owing(people: Person[], limit = 6): Person[] {
  return people.filter((p) => (p.due ?? 0) > 0).sort((a, b) => (b.due ?? 0) - (a.due ?? 0)).slice(0, limit);
}
