"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";

const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;

/** "Not now": hide this tip for two weeks. It comes back by itself if it is still true. */
export async function dismissTip(key: string): Promise<void> {
  const owner = await requireCap("reports.view");
  const k = String(key).slice(0, 120);
  if (!k) return;
  const until = new Date(Date.now() + TWO_WEEKS);
  await db.tipDismissal.upsert({ where: { ownerId_key: { ownerId: owner.id, key: k } }, create: { ownerId: owner.id, key: k, until }, update: { until } });
  revalidatePath("/tips");
}
