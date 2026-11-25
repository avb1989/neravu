import "server-only";
import { db } from "./db";
import { cleanScope } from "./scope-clean";

export type ScopeInfo = {
  /** Every property of the owner, oldest first. */
  properties: { id: string; name: string }[];
  /** The ones the owner chose, or null for all of them. */
  scope: string[] | null;
};

/**
 * The properties the owner chose to look at, read from what they chose last time (so it is the same on the next login).
 * Ids of properties that no longer exist are dropped. Choosing all of them is the same as choosing none: null.
 */
export async function ownerScope(ownerId: string): Promise<ScopeInfo> {
  const [properties, row] = await Promise.all([
    db.property.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    db.owner.findUnique({ where: { id: ownerId }, select: { dashScope: true } }),
  ]);
  return { properties, scope: cleanScope(row?.dashScope ?? null, properties.map((p) => p.id)) };
}
