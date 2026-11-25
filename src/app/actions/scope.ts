"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { cleanScope } from "@/lib/scope-clean";

/** The owner chose which properties to look at. It is kept, so the next login opens the same way. Empty means all. */
export async function saveDashScope(ids: string[]): Promise<void> {
  const owner = await requireOwner();
  const mine = (await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true } })).map((p) => p.id);
  const wanted = cleanScope(JSON.stringify(Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : []), mine);
  await db.owner.update({ where: { id: owner.id }, data: { dashScope: wanted ? JSON.stringify(wanted) : null } });
  revalidatePath("/", "layout");
}
