"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { enablePush, pushSupport } from "@/lib/push-client";

const KEY = "nv-alerts-snooze";
const WEEK = 7 * 24 * 60 * 60 * 1000;

/**
 * A banner at the top of the page that asks once, plainly, to turn on alerts on this phone (the browser itself never lets a site switch alerts on
 * without a tap). One tap on "Turn on" shows the browser's own question. "Not now" hides it for a week. It is not shown when alerts are already on,
 * when they were blocked in the browser, or when this browser cannot show them.
 */
export function AlertsAsk({ publicKey, token, audience }: { publicKey: string; token?: string; audience: "tenant" | "team" }) {
  const t = useT();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let snoozed = false;
    try {
      snoozed = Date.now() - Number(localStorage.getItem(KEY) ?? 0) < WEEK;
    } catch {
      /* private mode: just ask */
    }
    if (snoozed) return;
    pushSupport(publicKey).then((s) => setShow(s === "off"));
  }, [publicKey]);

  async function on() {
    setBusy(true);
    setErr(false);
    try {
      const r = await enablePush(publicKey, token);
      if (r === "on") return setDone(true);
      setShow(false);
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  }
  function later() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setShow(false);
  }

  if (done) return <p role="status" className="no-print mb-4 rounded-lg bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-700" data-testid="alerts-ask-done">✓ {t("ntOn")}</p>;
  if (!show) return null;
  return (
    <div role="region" aria-label={t("ntPromptTitle")} className="no-print mb-4 space-y-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3" data-testid="alerts-ask">
      <p className="font-bold text-brand-900">🔔 {t("ntPromptTitle")}</p>
      <p className="text-sm text-brand-700">{audience === "tenant" ? t("ntPromptTenant") : t("ntPromptTeam")}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={on} disabled={busy} data-testid="alerts-ask-on">
          {t("ntTurnOn")}
        </button>
        <button type="button" className="text-sm font-medium text-brand-700 underline" onClick={later} data-testid="alerts-ask-later">
          {t("ntNotNow")}
        </button>
        {err && <span className="text-sm text-red-700">{t("netError")}</span>}
      </div>
    </div>
  );
}
