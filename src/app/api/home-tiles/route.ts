import { db } from "@/lib/db";
import { currentActor } from "@/lib/auth";

/**
 * Save the order of the tiles on Home for the person signed in (owner or staff). Returns nothing stored.
 * A plain request, not a server action, so the page does not refresh (and flash) while someone is dragging tiles.
 */
export async function POST(req: Request) {
  const actor = await currentActor();
  if (!actor) return new Response(null, { status: 401 });
  let ids: unknown;
  try {
    ids = await req.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!Array.isArray(ids)) return new Response(null, { status: 400 });
  const clean = ids.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,24}$/.test(x)).slice(0, 40);
  const value = clean.length ? JSON.stringify(clean) : null;
  if (actor.role === "OWNER") await db.owner.update({ where: { id: actor.owner.id }, data: { homeTiles: value } });
  else if (actor.staff) await db.staff.update({ where: { id: actor.staff.id }, data: { homeTiles: value } });
  return new Response(null, { status: 204 });
}
