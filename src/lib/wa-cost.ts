/**
 * A rough monthly WhatsApp cost, from the counts and the owner-of-Neravu's own rates (INR per message, from Meta's rate card).
 * Template messages are charged at `template`. Normal messages (sent inside the 24-hour window) are charged at `service` after
 * `freeService` free ones each month. A rate that is not set gives no estimate for that part: nothing is guessed here.
 */
export type WaRates = { template: number | null; service: number | null; freeService: number };

const num = (v: string | undefined): number | null => {
  if (v === undefined || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export const ratesFromEnv = (env: Record<string, string | undefined> = process.env): WaRates => ({
  template: num(env.WA_RATE_TEMPLATE),
  service: num(env.WA_RATE_SERVICE),
  freeService: Math.max(0, Math.floor(num(env.WA_FREE_SERVICE) ?? 0)),
});

export function estimateCost(counts: { template: number; service: number }, r: WaRates): { template: number | null; service: number | null; total: number | null } {
  const template = r.template === null ? null : counts.template * r.template;
  const service = r.service === null ? null : Math.max(0, counts.service - r.freeService) * r.service;
  return { template, service, total: template === null || service === null ? null : template + service };
}
