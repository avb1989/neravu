"use client";

import { useT } from "@/lib/i18n/client";
import { SendRemindButton } from "@/components/send-to-tenant";

/** Send the tenant a rent reminder now (alert on their phone, email, My PG). */
export function RemindButton({ tenantId, again }: { tenantId: string; again?: boolean }) {
  const t = useT();
  return <SendRemindButton tenantId={tenantId} label={again ? t("remindAgain") : t("remind")} stacked={false} />;
}
