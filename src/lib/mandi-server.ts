import "server-only";
import { parseMandi, VEGS, wholesalePerKg, type MandiRow, type Veg, type Wholesale } from "./mandi";

/** The daily market prices: one resource of the open data portal. The address can be changed for testing. */
const BASE = process.env.DATA_GOV_IN_URL || "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070";

/** States whose markets are a fair stand-in when a state has too few prices of its own for a vegetable. */
export const NEAR: Record<string, string[]> = {
  Karnataka: ["Tamil Nadu", "Andhra Pradesh", "Telangana", "Kerala", "Maharashtra"],
  "Tamil Nadu": ["Karnataka", "Kerala", "Andhra Pradesh", "Telangana"],
  Telangana: ["Andhra Pradesh", "Karnataka", "Maharashtra", "Tamil Nadu"],
  "Andhra Pradesh": ["Telangana", "Tamil Nadu", "Karnataka"],
  Kerala: ["Tamil Nadu", "Karnataka"],
  Maharashtra: ["Karnataka", "Telangana", "Gujarat", "Madhya Pradesh"],
  Gujarat: ["Maharashtra", "Rajasthan", "Madhya Pradesh"],
  Rajasthan: ["Gujarat", "Madhya Pradesh", "Haryana", "Uttar Pradesh"],
};

/** Today's price lines for one vegetable in one state. Null when the key is missing or the portal cannot be reached. */
export async function stateRows(state: string, veg: Veg): Promise<MandiRow[] | null> {
  const key = process.env.DATA_GOV_IN_KEY;
  if (!key) return null;
  const url = `${BASE}?api-key=${encodeURIComponent(key)}&format=json&limit=300&filters[state.keyword]=${encodeURIComponent(state)}&filters[commodity]=${encodeURIComponent(VEGS[veg].api)}`;
  try {
    const r = await fetch(url, { next: { revalidate: 6 * 3600 }, signal: AbortSignal.timeout(7000) });
    if (!r.ok) return null;
    return parseMandi(await r.json());
  } catch {
    return null;
  }
}

/** The wholesale price of a vegetable for a state: its own markets if there are enough, otherwise the nearby states', marked as such. */
export async function wholesaleFor(state: string, veg: Veg): Promise<(Wholesale & { near: boolean }) | null> {
  const own = await stateRows(state, veg);
  if (own === null) return null;
  const w = wholesalePerKg(own, veg);
  if (w) return { ...w, near: false };
  const rows = (await Promise.all((NEAR[state] ?? []).map((s) => stateRows(s, veg)))).flatMap((r) => r ?? []);
  const near = wholesalePerKg(rows, veg, 4);
  return near ? { ...near, near: true } : null;
}
