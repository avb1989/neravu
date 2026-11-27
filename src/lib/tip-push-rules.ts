import type { Tip } from "./tips";

/** How a tip may be sent as a phone alert. Pure rules (no database), so they are easy to test. */
export const TIP_PUSH_EVERY_DAYS = 3;
/** The same tip is worded this many different ways, one after the other. */
export const TIP_PUSH_VARIANTS = 3;
/** At most this many tips to one owner on one day. */
export const TIP_PUSH_PER_DAY = 2;

export type TipKind = "over" | "empty" | "repair" | "job" | "heat" | "rain" | "season" | "grocery";

/** The kind of tip, from its id, so each kind has its own words. */
export function tipKind(id: string): TipKind {
  const k = id.split("-")[0];
  return (["over", "empty", "repair", "job", "heat", "rain", "season", "grocery"] as const).find((x) => x === k) ?? "job";
}

/** The only figures a conclusion may carry: the rupee amount of money tips and the city of weather tips. Never a name or a room. */
export function tipVars(tip: Tip): { money: number | null; city: string | null } {
  const kind = tipKind(tip.id);
  const money = "money" in tip.amount && (kind === "over" || kind === "empty" || kind === "repair" || kind === "grocery") ? Math.round(tip.amount.money) : null;
  const city = kind === "heat" || kind === "rain" ? tip.id.slice(kind.length + 1) : null;
  return { money, city };
}

export type LastPush = { lastAt: Date; sends: number };

/**
 * Which tips to send now: the big and medium ones (not small, not examples), not sent in the last 3 days, at most 2 a day. Tips never sent come first
 * (strongest first), then the ones that have waited longest, so a PG with many tips gets all of them in turn.
 * `sends` says how many times it went before, so the wording can change.
 */
export function pickTips(tips: Tip[], last: Map<string, LastPush>, now: Date, perDay = TIP_PUSH_PER_DAY): { tip: Tip; sends: number }[] {
  // A little under 3 days, so a daily job that runs a few minutes earlier or later still sends on the third day.
  const gap = TIP_PUSH_EVERY_DAYS * 24 * 3600_000 - 3600_000;
  // Already sent today (a run that is repeated, or started again by hand) counts against the day's 2.
  const sentToday = [...last.values()].filter((l) => now.getTime() - l.lastAt.getTime() < 20 * 3600_000).length;
  const room = Math.max(0, perDay - sentToday);
  return tips
    .filter((t) => !t.sample && (t.level === "BIG" || t.level === "MEDIUM"))
    .filter((t) => {
      const l = last.get(t.id);
      return !l || now.getTime() - l.lastAt.getTime() >= gap;
    })
    .map((t) => ({ tip: t, sends: last.get(t.id)?.sends ?? 0 }))
    .sort((a, b) => {
      const la = last.get(a.tip.id)?.lastAt.getTime();
      const lb = last.get(b.tip.id)?.lastAt.getTime();
      if (la === undefined && lb !== undefined) return -1;
      if (lb === undefined && la !== undefined) return 1;
      if (la !== undefined && lb !== undefined && la !== lb) return la - lb;
      return b.tip.rank - a.tip.rank;
    })
    .slice(0, room);
}
