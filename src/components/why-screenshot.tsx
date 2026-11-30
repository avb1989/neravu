"use client";

import { SheetButton, useSheet } from "@/components/sheet";
import { useT } from "@/lib/i18n/client";

/**
 * The one reason, in order, for the screenshot and the wait: no payment gateway, hence a screenshot, hence a wait,
 * hence the PG confirms from its bank statement. A line under the upload, and a "Why?" that opens the four steps.
 */
export function WhyScreenshot() {
  const t = useT();
  return (
    <p className="text-xs text-muted" data-testid="why-line">
      {t("whyLine")}{" "}
      <SheetButton label={t("whyLink")} title={t("whyTitle")} className="font-semibold text-brand-600 underline underline-offset-2" testid="why-open">
        <WhyChain />
      </SheetButton>
    </p>
  );
}

function WhyChain() {
  const t = useT();
  const sheet = useSheet();
  const steps = [
    [t("whyS1T"), t("whyS1")],
    [t("whyS2T"), t("whyS2")],
    [t("whyS3T"), t("whyS3")],
    [t("whyS4T"), t("whyS4")],
  ];
  return (
    <div className="space-y-4" data-testid="why-chain">
      <ol className="space-y-3">
        {steps.map(([title, body], i) => (
          <li key={i} className="flex gap-3">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{i + 1}</span>
            <span className="text-sm">
              <b>{title}</b> <span className="text-muted">{body}</span>
            </span>
          </li>
        ))}
      </ol>
      <button type="button" className="btn-secondary w-full justify-center" onClick={() => sheet?.close()}>{t("whyGotIt")}</button>
    </div>
  );
}

/** After sending: where the payment stands, in three steps, and what to do if it takes long. */
export function PaymentWait({ utr, phone }: { utr: string | null; phone: string | null }) {
  const t = useT();
  return (
    <div className="mt-3 space-y-3" data-testid="payment-wait">
      <ol className="space-y-3">
        <Step state="done" n="✓" title={t("waitDone")} sub={utr ? `UTR ${utr}` : null} />
        <Step state="now" n="2" title={t("waitCheck")} sub={t("waitCheckSub")} />
        <Step state="next" n="3" title={t("waitReceipt")} sub={t("waitReceiptSub")} last />
      </ol>
      <p className="text-xs text-muted">
        {t("waitLonger")} {phone && <a className="font-semibold text-brand-600 underline" href={`tel:${phone}`}>{t("call")}</a>}
      </p>
    </div>
  );
}

function Step({ state, n, title, sub, last = false }: { state: "done" | "now" | "next"; n: string; title: string; sub: string | null; last?: boolean }) {
  const dot = state === "done" ? "bg-emerald-700 text-white" : state === "now" ? "bg-marigold-400 text-brand-900" : "bg-line text-ink/75";
  return (
    <li className="relative flex gap-3">
      {!last && <span className="absolute top-7 bottom-[-0.75rem] left-[13px] w-0.5 bg-line" aria-hidden />}
      <span className={`grid h-7 w-7 flex-none place-items-center rounded-full text-sm font-bold ${dot}`}>{n}</span>
      <span className="text-sm">
        <b className="block">{title}</b>
        {sub && <span className="text-xs text-muted">{sub}</span>}
      </span>
    </li>
  );
}
