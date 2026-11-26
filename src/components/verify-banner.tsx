"use client";

import { useActionState } from "react";
import { confirmOwnerEmailCode, startOwnerEmailCode } from "@/app/actions/account";
import { useT } from "@/lib/i18n/client";

/**
 * A gentle reminder for owners whose email is missing or not yet verified: ask for a 6-digit code, then type it here. Nothing is blocked.
 * `email` is null when the owner never gave one (they type it here).
 */
export function VerifyBanner({ email }: { email: string | null }) {
  const t = useT();
  const [sent, send, sending] = useActionState(startOwnerEmailCode, undefined);
  const [done, confirm, confirming] = useActionState(confirmOwnerEmailCode, undefined);
  if (done?.ok) return <div role="status" className="no-print mb-4 rounded-lg bg-green-50 px-4 py-2.5 text-sm font-medium text-green-800">{done.ok}</div>;
  return (
    <div role="status" data-testid="email-banner" className="no-print mb-4 space-y-2 rounded-lg bg-marigold-100 px-4 py-3 text-sm text-marigold-700">
      <p>{email ? t("otpBannerVerify", { email }) : t("otpBannerAdd")}</p>
      {!sent?.ok ? (
        <form action={send} className="flex flex-wrap items-center gap-2">
          {!email && <input className="input max-w-xs" name="email" type="email" autoComplete="email" required placeholder={t("emailRequiredLbl")} />}
          <button type="submit" className="btn-primary btn-sm" disabled={sending}>
            {t("otpSendCode")}
          </button>
          {sent?.error && <span className="text-red-700">{sent.error}</span>}
        </form>
      ) : (
        <form action={confirm} className="flex flex-wrap items-center gap-2">
          <span className="w-full">{sent.ok}</span>
          <input className="input w-40 text-center tracking-[0.4em]" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="••••••" aria-label={t("otpCodeLabel")} data-testid="banner-otp-code" />
          <button type="submit" className="btn-primary btn-sm" disabled={confirming}>
            {t("otpVerify")}
          </button>
          {done?.error && <span className="text-red-700">{done.error}</span>}
        </form>
      )}
    </div>
  );
}
