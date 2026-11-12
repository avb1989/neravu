"use client";

import { useState, useTransition } from "react";
import { reconcilePayment } from "@/app/actions/payments";
import { useT } from "@/lib/i18n/client";

/** The owner has checked the money (their bank or UPI app): mark it reconciled, and the receipt goes to the tenant. */
export function ReconcileButton({ id }: { id: number }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  return (
    <span className="block">
      <button
        type="button"
        className="btn-secondary btn-sm mt-1"
        disabled={pending}
        data-testid="reconcile-btn"
        onClick={() => window.confirm(t("rcConfirm")) && start(async () => setMsg(await reconcilePayment(id)))}
      >
        {pending ? "…" : t("rcMarkBtn")}
      </button>
      {msg?.error && <span role="alert" className="block text-xs text-red-700">{msg.error}</span>}
    </span>
  );
}
