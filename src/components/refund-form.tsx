"use client";

import { useActionState, useEffect, useState, startTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { payRefund } from "@/app/actions/settlement";
import { PhotoPick } from "@/components/photo-pick";
import { toast } from "@/components/toast";
import type { FormAction, FormState } from "@/components/action-form";

/** Pay back the deposit: how it was paid, and a screenshot (or photo) of the payment, which is required. */
export function RefundForm({ tenantId, name, amount }: { tenantId: string; name: string; amount: string }) {
  const t = useT();
  const router = useRouter();
  const [state, dispatch, pending] = useActionState(payRefund.bind(null, tenantId) as FormAction, undefined as FormState);
  const [hasProof, setHasProof] = useState(false);
  useEffect(() => {
    if (state?.ok) {
      toast(state.ok);
      router.refresh();
    }
  }, [state, router]);
  return (
    <form
      className="w-full space-y-3 rounded-2xl border border-line bg-white p-4"
      data-testid="refund-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!hasProof) return;
        if (!window.confirm(t("setPayRefundConfirm", { name, amt: amount }))) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <p className="font-semibold text-brand-900">{t("setRefundTitle", { amt: amount })}</p>
      <label className="block">
        <span className="label">{t("setRefundHow")}</span>
        <select name="how" className="input" defaultValue="UPI">
          <option value="CASH">{t("method_CASH")}</option>
          <option value="UPI">{t("method_UPI")}</option>
          <option value="BANK">{t("method_BANK")}</option>
        </select>
      </label>
      <div>
        <span className="label">{t("setProofLabel")} *</span>
        <PhotoPick name="proof" label={t("setProofAdd")} testid="refund-proof" onPick={() => setHasProof(true)} />
        <p className="mt-1 text-xs text-muted">{t("setProofHint")}</p>
      </div>
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">✓ {state.ok}</p>}
      <button type="submit" className="btn-primary w-full" disabled={pending || !hasProof} data-testid="refund-submit">
        {t("setPayRefund", { amt: amount })}
      </button>
      {!hasProof && <p className="text-xs text-marigold-700">{t("setProofNeeded")}</p>}
    </form>
  );
}
