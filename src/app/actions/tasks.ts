"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { optStr, str } from "@/lib/forms";
import { getT } from "@/lib/i18n/server";
import { isSkipReason } from "@/lib/tasks-rules";
import type { FormState } from "@/components/action-form";

/**
 * "I could not do this today", always with a reason from a short list. There is no way to tick a job as done:
 * a job closes when its evidence appears. A skipped job goes into the owner's evening report and comes back tomorrow.
 */
export async function skipTask(id: string, _: FormState, fd: FormData): Promise<FormState> {
  const { owner, staff } = await requireActor();
  const { t } = await getT();
  const reason = str(fd, "reason");
  if (!isSkipReason(reason)) return { error: t("tkPickReason") };
  const note = optStr(fd, "note")?.slice(0, 200) ?? null;
  if (reason === "OTHER" && !note) return { error: t("tkNoteNeeded") };
  const r = await db.dayTask.updateMany({
    where: { id, ownerId: owner.id, status: "OPEN" },
    data: { status: "SKIPPED", skipReason: reason, skipNote: note, skippedBy: staff?.name ?? owner.name },
  });
  if (!r.count) return { error: t("claimGone") };
  revalidatePath("/", "layout");
  return { ok: t("tkSkipped"), at: Date.now() };
}
