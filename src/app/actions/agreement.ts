"use server";

import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";
import { nudgeAgreement } from "@/lib/agreement";
import { getT } from "@/lib/i18n/server";
import type { FormState } from "@/components/action-form";

/** The owner (or manager) asks one tenant again, on WhatsApp, to accept the agreement. */
export async function nudgeAgreementAction(tenantId: string, _: FormState): Promise<FormState> {
  const owner = await requireCap("tenants.manage");
  const { t } = await getT();
  const tn = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id }, select: { id: true } });
  if (!tn) return { error: t("claimGone") };
  await nudgeAgreement(owner.id, tn.id);
  return { ok: t("agrReminded"), at: Date.now() };
}
