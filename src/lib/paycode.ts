/** Lowest code 1..99 not used by another tenant. null when all 99 are taken (very large PGs). */
export function pickPayCode(used: Iterable<number | null | undefined>): number | null {
  const taken = new Set<number>();
  for (const u of used) if (typeof u === "number") taken.add(u);
  for (let c = 1; c <= 99; c++) if (!taken.has(c)) return c;
  return null;
}

/** "8500.37": the amount a tenant is asked to pay over UPI, rupees plus their paise tag. */
export function taggedAmount(rupees: number, paise: number | null | undefined): string {
  const p = paise && paise > 0 && paise < 100 ? paise : 0;
  return `${Math.max(0, Math.round(rupees))}.${String(p).padStart(2, "0")}`;
}

/** "₹8,500.37" for showing to people. */
export function taggedRupees(rupees: number, paise: number | null | undefined): string {
  const [r, p] = taggedAmount(rupees, paise).split(".");
  return `₹${Number(r).toLocaleString("en-IN")}.${p}`;
}

/**
 * A new paise tag for each tenant every month. Rules: nobody gets the code they had last month, and no two
 * people share a code in the same month (so "7000.09" belongs to one tenant only). A PG with more than 99 people
 * cannot have 99 different codes, so then a code is reused only between people with a different rent.
 * `taken` are codes already used this month by tenants who keep theirs.
 */
export function assignMonthlyCodes(
  tenants: { id: string; rent: number; prev: number | null }[],
  taken: { rent: number; code: number }[] = [],
  rand: () => number = Math.random,
): Map<string, number> {
  const out = new Map<string, number>();
  const all = new Set(taken.map((x) => x.code));
  const byRent = new Map<number, Set<number>>();
  for (const x of taken) byRent.set(x.rent, (byRent.get(x.rent) ?? new Set()).add(x.code));
  const order = [...tenants].sort(() => rand() - 0.5);
  const pick = (ok: (c: number) => boolean): number | null => {
    const free: number[] = [];
    for (let c = 1; c <= 99; c++) if (ok(c)) free.push(c);
    return free.length ? free[Math.floor(rand() * free.length)] : null;
  };
  for (const t of order) {
    const same = byRent.get(t.rent) ?? new Set<number>();
    const code = pick((c) => !all.has(c) && c !== t.prev) ?? pick((c) => !same.has(c) && c !== t.prev) ?? pick((c) => !same.has(c)) ?? 1 + Math.floor(rand() * 99);
    out.set(t.id, code);
    all.add(code);
    byRent.set(t.rent, same.add(code));
  }
  return out;
}

/** The paise of an amount read from a screenshot: 7000.09 -> 9. Works in whole paise to avoid float noise. */
export const paiseOf = (amount: number): number => Math.round(amount * 100) % 100;
