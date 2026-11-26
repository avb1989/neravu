import "server-only";
import { headers } from "next/headers";

// In-memory, per server instance: slows bursts on public endpoints; not a hard guarantee on serverless.
const hits = new Map<string, number[]>();

export async function tooMany(bucket: string, max: number, windowMs: number): Promise<boolean> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

/**
 * Count one try against a key that is not an address (like one property's link) and say whether it is over the allowance. Many tenants of one PG
 * share the PG's Wi-Fi, so one address can legitimately send a whole building's forms; a ceiling per link keeps a flood out instead.
 */
export function tooManyKey(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return false;
}

/** The caller's address, as far as the server can tell. */
export async function clientIp(): Promise<string> {
  return ((await headers()).get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
}

/** Has this key already used up its allowance? Only looks: nothing is counted. */
export function overLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  hits.set(key, recent);
  return recent.length >= max;
}

/** Count one more try against this key (used for failed sign-ins only). */
export function noteHit(key: string): void {
  const list = hits.get(key) ?? [];
  list.push(Date.now());
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
}
