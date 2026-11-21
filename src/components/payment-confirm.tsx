"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { reconcilePayment, rejectPayment } from "@/app/actions/payments";
import { useT } from "@/lib/i18n/client";
import { toast } from "@/components/toast";

/**
 * A tenant's payment waiting for the owner: one tap on "Received" confirms it (the receipt goes to the tenant), and
 * "Not received" takes it off so the amount is back on their dues. Only "Not received" asks first, since it undoes the payment.
 */
export function PaymentConfirm({ id, compact = false, big = false }: { id: number; compact?: boolean; big?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const run = (fn: () => Promise<{ ok?: string; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg(r);
      // The row goes once the list refreshes, so the result (and who was told on WhatsApp) is also shown as a message that stays.
      if (r.ok) toast(r.ok);
      router.refresh();
    });
  if (msg?.ok) return <span className="block text-xs font-semibold text-brand-700" role="status" data-testid="pay-confirm-done">{msg.ok}</span>;
  return (
    <span className={`flex items-center gap-2 ${big ? "w-full" : `flex-wrap ${compact ? "mt-1" : ""}`}`} data-testid="pay-confirm">
      <button type="button" className={big ? "btn-primary flex-1" : "btn-primary btn-sm"} disabled={pending} data-testid="pay-received" onClick={() => run(() => reconcilePayment(id))}>
        {pending ? "…" : t("todayReceived")}
      </button>
      <button
        type="button"
        className={big ? "btn-secondary flex-1" : "btn-secondary btn-sm"}
        disabled={pending}
        data-testid="pay-not-received"
        onClick={() => window.confirm(t("payNotReceivedConfirm")) && run(() => rejectPayment(id))}
      >
        {t("todayNotReceived")}
      </button>
      {msg?.error && <span role="alert" className="block w-full text-xs text-red-700">{msg.error}</span>}
    </span>
  );
}
