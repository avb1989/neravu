/** The "first week" guide on Home: shown for 7 days from the first time this browser opens Home, unless it is closed. */
export const FIRST_WEEK_MS = 7 * 24 * 3600 * 1000;

export function firstWeekVisible(startedAt: number | null, now: number, dismissed: boolean): boolean {
  if (dismissed) return false;
  if (startedAt === null) return true; // first visit: the clock starts now
  return now - startedAt < FIRST_WEEK_MS;
}
