"use client";

import { useState, useTransition } from "react";
import { startBillingPayment } from "@/app/actions/billing";
import { useT } from "@/lib/i18n/client";

/** Pick 1, 3 or 12 months, then Pay: opens Razorpay. `options` carries the amounts worked out on the server. */
export function BillingPay({ options }: { options: { months: number; amount: number }[] }) {
  const t = useT();
  const [months, setMonths] = useState(options[0]?.months ?? 1);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const chosen = options.find((o) => o.months === months) ?? options[0];
  if (!chosen) return null;
  return (
    <div className="space-y-3" data-testid="billing-pay">
      <p className="text-sm font-semibold text-brand-900">{t("billPayFor")}</p>
      <div className="grid grid-cols-3 gap-2">
        {options.map((o) => (
          <button
            key={o.months}
            type="button"
            onClick={() => setMonths(o.months)}
            aria-pressed={o.months === months}
            data-testid={`bill-months-${o.months}`}
            className={`rounded-xl border px-2 py-3 text-center text-sm font-semibold ${o.months === months ? "border-brand-600 bg-brand-50 text-brand-900" : "border-line bg-white text-muted"}`}
          >
            <span className="block">{o.months === 1 ? t("billMonth1") : t("billMonths", { n: o.months })}</span>
            <span className="block text-xs font-normal">₹{o.amount.toLocaleString("en-IN")}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn-primary w-full justify-center"
        disabled={pending || redirecting}
        data-testid="bill-pay"
        onClick={() =>
          start(async () => {
            setError("");
            const res = await startBillingPayment(months);
            if (res.url) {
              setRedirecting(true);
              window.location.href = res.url;
            } else setError(res.error ?? t("billError"));
          })
        }
      >
        {pending || redirecting ? t("payRedirecting") : t("billPayBtn", { amt: chosen.amount.toLocaleString("en-IN") })}
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p className="text-xs text-muted">{t("billPayNote")}</p>
    </div>
  );
}
