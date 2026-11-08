// The exact amount a tenant is asked to pay is what they owe, moved by a small "tag" of up to ₹1.48 either way
// (so 8,000 may be asked as 7998.52, 7999.37, 8000.11 or 8001.48). The tag makes the exact amount belong to one tenant
// and one month. Averaged over many tenants the tags cancel out, and the difference is kept on each payment.

/** The largest tag, in paise, in either direction. */
export const MAX_OFFSET = 148;
/** Every tag: -148..-1 and 1..148 paise (never 0, so a tagged amount is never a plain round one). */
export const OFFSETS: number[] = Array.from({ length: MAX_OFFSET * 2 }, (_, i) => (i < MAX_OFFSET ? i - MAX_OFFSET : i - MAX_OFFSET + 1));
/** How many different amounts one rupee figure can take: also how many months one tenant can go without a repeat. */
export const CAPACITY = OFFSETS.length;

/** How long amounts are kept apart: still payable, and for how long after. */
export const KEEP = { openDays: 400, recentDays: 180, ownYears: 5 } as const;

export type Taken = { open: Set<number>; recent: Set<number>; mine: Set<number> };

/**
 * Choose this tenant's tag. It must not make an amount that is still open for anyone of this owner (all properties),
 * nor one used in the last ~6 months, nor one this tenant had in the last 5 years. If those cannot all be met (a huge PG
 * with one rent), the rules are relaxed in this order: first the recent ones, then the open ones. Never the tenant's own.
 */
export function pickOffset(base: number, taken: Taken, rand: () => number = Math.random): number | null {
  if (base < 2) return null; // too small to tag
  const ok = (d: number, ...sets: Set<number>[]) => {
    const amt = base * 100 + d;
    return amt >= 100 && sets.every((s) => !s.has(amt));
  };
  for (const sets of [[taken.open, taken.recent, taken.mine], [taken.open, taken.mine], [taken.mine]]) {
    const free = OFFSETS.filter((d) => ok(d, ...sets));
    if (free.length) return free[Math.floor(rand() * free.length)];
  }
  return null;
}

/** 798852 -> "7988.52" */
export const fmtAmount = (amountPaise: number) => `${Math.floor(amountPaise / 100)}.${String(amountPaise % 100).padStart(2, "0")}`;

export type Issued = { tenantId: string; amountPaise: number; status: string; issuedAt: Date };

/** Whose exact amount is this? Only when exactly one tenant has it. An amount still open wins over an old paid one. */
export function matchAmount<T extends Issued>(rows: T[], amountPaise: number): T | null {
  const hits = rows.filter((r) => r.amountPaise === amountPaise);
  const open = hits.filter((r) => r.status === "OPEN");
  const pool = open.length ? open : hits;
  const tenants = new Set(pool.map((r) => r.tenantId));
  if (tenants.size !== 1) return null;
  return [...pool].sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())[0];
}

export type PayItem = { label: string; rupees: number };

/**
 * What a tenant can pay now, each with its own exact amount: the oldest unpaid month first, and (when more than one
 * month is owed) everything. A payment of an amount settles exactly what it was shown for, so a late payment is
 * always tied to the month it was for. `open` are the unpaid charges, oldest first.
 */
export function payItems(open: { dueDate: Date; open: number }[], outstanding: number): PayItem[] {
  if (outstanding <= 0) return [];
  const month = (d: Date) => d.toISOString().slice(0, 7);
  const first = open[0] ? month(open[0].dueDate) : null;
  const firstTotal = first ? open.filter((c) => month(c.dueDate) === first).reduce((s, c) => s + c.open, 0) : 0;
  const sum = open.reduce((s, c) => s + c.open, 0);
  // Several months owed and the figures add up: the oldest month, then everything. Otherwise one amount for everything.
  if (first && sum === outstanding && firstTotal > 0 && firstTotal < outstanding) return [{ label: first, rupees: firstTotal }, { label: "ALL", rupees: outstanding }];
  return [{ label: "ALL", rupees: outstanding }];
}
