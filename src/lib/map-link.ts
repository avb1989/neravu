// A property's place on Google Maps: the owner pastes a link, or taps "use my current location". Pure helpers, no network.

export type MapPlace = { url: string; lat: number | null; lng: number | null };

const HOSTS = new Set(["google.com", "www.google.com", "maps.google.com", "google.co.in", "www.google.co.in", "maps.app.goo.gl", "goo.gl", "g.co", "maps.apple.com"]);

const inRange = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** The link that opens a pin at these coordinates. */
export const mapUrlFor = (lat: number, lng: number): string => `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`;

function coordsIn(text: string): { lat: number; lng: number } | null {
  const pats = [/@(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/, /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/, /[?&](?:q|ll|query|destination|daddr|center)=(-?\d{1,3}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/i];
  for (const re of pats) {
    const m = text.match(re);
    if (m && inRange(Number(m[1]), Number(m[2]))) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

/**
 * What the owner typed or pasted: a Google Maps link (full or short), or two numbers like "12.9716, 77.5946".
 * Returns null if it is neither. Only https links on Google's own addresses are kept, so a property page never links somewhere else.
 */
export function parseMapInput(raw: string): MapPlace | null {
  const s = raw.trim();
  if (!s) return null;
  const pair = s.match(/^(-?\d{1,3}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)$/);
  if (pair) {
    const lat = Number(pair[1]);
    const lng = Number(pair[2]);
    return inRange(lat, lng) ? { url: mapUrlFor(lat, lng), lat, lng } : null;
  }
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname.toLowerCase())) return null;
  const host = u.hostname.toLowerCase();
  // On google.com the link must be a maps one (not, say, a search page).
  if ((host === "google.com" || host === "www.google.com" || host === "google.co.in" || host === "www.google.co.in") && !u.pathname.startsWith("/maps")) return null;
  if (host === "goo.gl" && !u.pathname.startsWith("/maps")) return null;
  const c = coordsIn(decodeURIComponent(u.pathname) + u.search);
  return { url: u.toString().slice(0, 500), lat: c?.lat ?? null, lng: c?.lng ?? null };
}

/** From the "use my current location" button: two numbers in hidden fields. */
export function placeFromCoords(latRaw: unknown, lngRaw: unknown): MapPlace | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (latRaw === "" || lngRaw === "" || latRaw == null || lngRaw == null || !inRange(lat, lng)) return null;
  return { url: mapUrlFor(lat, lng), lat, lng };
}
