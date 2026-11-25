import "server-only";
import type { Day } from "./tips-outside";

/** The state a city is in, as named in the price data (nothing but the city name is sent). Null when it cannot be told. */
export async function cityState(city: string): Promise<string | null> {
  const name = city.trim().slice(0, 60);
  if (!name) return null;
  try {
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&country_code=IN&language=en`, { next: { revalidate: 30 * 86400 }, signal: AbortSignal.timeout(4000) });
    if (!g.ok) return null;
    return ((await g.json()) as { results?: { admin1?: string }[] }).results?.[0]?.admin1 ?? null;
  } catch {
    return null;
  }
}

/** Seven days of forecast for a city, or null if it cannot be had. Only the city's name is sent, never anything about the owner. */
export async function cityForecast(city: string): Promise<Day[] | null> {
  const name = city.trim().slice(0, 60);
  if (!name) return null;
  try {
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=1&country_code=IN&language=en`, { next: { revalidate: 7 * 86400 }, signal: AbortSignal.timeout(4000) });
    if (!g.ok) return null;
    const hit = ((await g.json()) as { results?: { latitude: number; longitude: number }[] }).results?.[0];
    if (!hit) return null;
    const lat = hit.latitude.toFixed(1), lon = hit.longitude.toFixed(1); // about 10 km: enough for weather
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FKolkata&forecast_days=7`, { next: { revalidate: 6 * 3600 }, signal: AbortSignal.timeout(4000) });
    if (!f.ok) return null;
    const d = ((await f.json()) as { daily?: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[] } }).daily;
    if (!d?.time?.length) return null;
    return d.time.map((date, i) => ({ date, max: d.temperature_2m_max[i] ?? 0, min: d.temperature_2m_min[i] ?? 0, rain: d.precipitation_sum[i] ?? 0 }));
  } catch {
    return null;
  }
}
