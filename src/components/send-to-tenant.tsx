"use client";

import { useState, useTransition } from "react";
import type { TenantSendResult } from "@/app/actions/tenant-send";
import { remindTenantNow, sendBillNow, sendSettlementNow, sendWelcomeNow } from "@/app/actions/tenant-send";
import { resendReceipt } from "@/app/actions/payments";
import { useT } from "@/lib/i18n/client";


/**
 * A button that sends something to one tenant (a reminder, the bill, the welcome...) as an alert on their phone, by email and in My PG,
 * and says who it reached. Nothing goes on WhatsApp.
 */
export function SendToTenant({ action, label, testid, className = "btn-primary btn-sm", stacked = false }: { action: () => Promise<TenantSendResult>; label: string; testid?: string; className?: string; /** Put the result under the button instead of beside it. */ stacked?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<TenantSendResult>();
  return (
    <span className={stacked ? "flex flex-col items-start gap-1" : "inline-flex flex-wrap items-center gap-2"}>
      <button type="button" className={className} disabled={pending} data-testid={testid} onClick={() => start(async () => setMsg(await action()))}>
        {pending ? "…" : label}
      </button>
      {msg?.ok && <span role="status" className="text-xs font-semibold text-brand-700" data-testid={testid ? `${testid}-ok` : undefined}>{msg.ok}</span>}
      {msg?.error && <span role="alert" className="text-xs font-semibold text-red-700">{msg.error}</span>}
    </span>
  );
}

/** Ready-made buttons for server pages: they take the tenant's id (a server page cannot pass a function down). */

export function SendBillButton({ tenantId }: { tenantId: string }) {
  const t = useT();
  return <SendToTenant action={() => sendBillNow(tenantId)} label={t("todaySendBill")} testid="send-bill" stacked />;
}
export function SendRemindButton({ tenantId, label, className, stacked = true }: { tenantId: string; label?: string; className?: string; stacked?: boolean }) {
  const t = useT();
  return <SendToTenant action={() => remindTenantNow(tenantId)} label={label ?? t("remind")} testid="send-remind" className={className} stacked={stacked} />;
}
export function SendWelcomeButton({ tenantId, className }: { tenantId: string; className?: string }) {
  const t = useT();
  return <SendToTenant action={() => sendWelcomeNow(tenantId)} label={t("welcomeBtn")} testid="send-welcome" className={className} stacked />;
}
export function SendSettlementButton({ tenantId }: { tenantId: string }) {
  const t = useT();
  return <SendToTenant action={() => sendSettlementNow(tenantId)} label={t("setSendWa")} testid="send-settlement" className="btn-primary" stacked />;
}
export function SendReceiptButton({ paymentId, className, label }: { paymentId: number; className?: string; label?: string }) {
  const t = useT();
  return <SendToTenant action={async () => resendReceipt(paymentId)} label={label ?? t("shareReceipt")} testid="send-receipt" className={className} stacked />;
}
