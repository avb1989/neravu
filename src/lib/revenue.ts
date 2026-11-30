// Rent counted in the month it is FOR. Pure helpers (no database).

const firstOfMonth = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));

/** The month a charge belongs to: rent counts in its billing month ("2026-11"); every other charge in the month it falls due. */
export function revenueMonth(c: { type: string; period: string | null; dueDate: Date }): Date {
  if (c.type === "RENT" && c.period && /^\d{4}-\d{2}$/.test(c.period)) {
    const [y, m] = c.period.split("-").map(Number);
    if (m >= 1 && m <= 12) return new Date(Date.UTC(y, m - 1, 1));
  }
  return firstOfMonth(c.dueDate);
}

/** The months from [from, to) as "YYYY-MM" (both are first days of months). */
export function periodsBetween(from: Date, to: Date): string[] {
  const out: string[] = [];
  for (let d = new Date(from); d < to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  return out;
}
