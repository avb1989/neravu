"use client";

import { useEffect, useState } from "react";
import { checkJoinEmailCode, sendJoinEmailCode } from "@/app/actions/join-email";
import { useJoinEmailVerified } from "@/components/join-form";
import { useT } from "@/lib/i18n/client";

const RESEND_AFTER = 30;

/**
 * The email box of the Join form, with a Verify button beside it. Verify emails a 6-digit code and a code box opens just below; once the code is right
 * the email is marked verified and the form can be sent. Changing the email afterwards takes the tick away.
 */
export function JoinEmailField({ propertyId }: { propertyId: string }) {
  const t = useT();
  const setVerified = useJoinEmailVerified();
  const [email, setEmail] = useState("");
  const [phase, setPhase] = useState<"idle" | "sent" | "verified">("idle");
  const [code, setCode] = useState("");
  const [proof, setProof] = useState("");
  const [note, setNote] = useState<{ ok?: string; error?: string }>({});
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const reset = () => {
    setPhase("idle");
    setCode("");
    setProof("");
    setNote({});
    setVerified(false);
  };

  async function send() {
    setBusy(true);
    setNote({});
    const fd = new FormData();
    fd.set("email", email.trim());
    const r = await sendJoinEmailCode(propertyId, fd);
    setBusy(false);
    if (r.error) return setNote({ error: r.error });
    setPhase("sent");
    setCode("");
    setWait(RESEND_AFTER);
    setNote({ ok: r.ok });
  }

  async function check(c: string) {
    setBusy(true);
    setNote({});
    const fd = new FormData();
    fd.set("email", email.trim());
    fd.set("code", c);
    const r = await checkJoinEmailCode(propertyId, fd);
    setBusy(false);
    if (r.error || !r.proof) return setNote({ error: r.error });
    setProof(r.proof);
    setPhase("verified");
    setNote({});
    setVerified(true);
  }

  return (
    <div className="space-y-2" data-testid="join-email-block">
      <label className="block">
        <span className="label">{t("email")}</span>
        <div className="flex gap-2">
          <input
            name="email"
            type="email"
            className="input min-w-0 flex-1"
            required
            maxLength={120}
            autoComplete="email"
            inputMode="email"
            data-testid="join-email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (phase !== "idle") reset();
            }}
          />
          {phase === "verified" ? (
            <span className="inline-flex shrink-0 items-center rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-700" data-testid="email-verified">✓ {t("jvVerifiedShort")}</span>
          ) : (
            <button type="button" className="btn-secondary shrink-0" disabled={busy || !valid || (phase === "sent" && wait > 0)} onClick={send} data-testid="email-verify">
              {busy && phase === "idle" ? "…" : phase === "sent" ? (wait > 0 ? `${t("jvResendShort")} (${wait})` : t("jvResendShort")) : t("jvVerifyBtn")}
            </button>
          )}
        </div>
        <span className="mt-1 block text-xs text-muted">{t("joinEmailHint")}</span>
      </label>
      <input type="hidden" name="emailProof" value={proof} />
      {phase === "sent" && (
        <div className="rounded-xl bg-canvas p-3" data-testid="email-code-block">
          <label className="block">
            <span className="label">{t("jvCodeLabel")}</span>
            <div className="flex gap-2">
              <input
                className="input min-w-0 flex-1 tracking-[0.3em]"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="------"
                value={code}
                data-testid="email-code"
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                  setCode(v);
                }}
              />
              <button type="button" className="btn-primary shrink-0" disabled={busy || code.length !== 6} onClick={() => check(code)} data-testid="email-check">
                {busy ? "…" : t("jvCheckBtn")}
              </button>
            </div>
          </label>
                  </div>
      )}
      {note.ok && phase === "sent" && <p role="status" className="text-xs font-semibold text-brand-700">{note.ok}</p>}
      {note.error && <p role="alert" className="text-xs font-semibold text-red-700">{note.error}</p>}
    </div>
  );
}
