"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

type State = "checking" | "unsupported" | "needsHome" | "off" | "denied" | "on" | "busy";

const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/**
 * "Get alerts on this phone": asks the browser's permission, signs this phone up with the server, and lets the person send themselves a test or
 * turn alerts off. For a tenant it knows who they are by the secret in their My PG link (`token`); for the team, by the sign-in.
 * iPhone only shows alerts for a page added to the Home Screen, so there it explains that first.
 */
export function PushPrompt({ publicKey, token, audience }: { publicKey: string; token?: string; audience: "tenant" | "team" }) {
  const { t, lang } = useI18n();
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      if (!publicKey) return setState("unsupported");
      const iphone = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const home = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (iphone && !home) return setState("needsHome");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        setState(sub && Notification.permission === "granted" ? "on" : "off");
      } catch {
        setState("off");
      }
    })();
  }, [publicKey]);

  async function turnOn() {
    setMsg("");
    setState("busy");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) }));
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), token }) });
      if (!res.ok) throw new Error("subscribe");
      setState("on");
    } catch {
      setState("off");
      setMsg(t("netError"));
    }
  }

  async function turnOff() {
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/unsubscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
    } finally {
      setState("off");
    }
  }

  async function sendTest() {
    setMsg("");
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return setState("off");
    const res = await fetch("/api/push/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint, lang }) });
    const done = res.ok ? ((await res.json().catch(() => ({}))) as { ok?: boolean }).ok : false;
    setMsg(done ? t("ntTestSent") : t("netError"));
  }

  if (state === "checking") return null;
  return (
    <div className="space-y-3" data-testid="push-prompt" data-state={state}>
      <div>
        <p className="font-bold text-brand-900">{t("ntPromptTitle")}</p>
        <p className="text-sm text-muted">{audience === "tenant" ? t("ntPromptTenant") : t("ntPromptTeam")}</p>
      </div>
      {state === "unsupported" && <p className="rounded-lg bg-canvas px-3 py-2 text-sm text-muted">{publicKey ? t("ntUnsupported") : t("ntNotReady")}</p>}
      {state === "needsHome" && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700" data-testid="push-ios">{t("ntIosHint")}</p>}
      {state === "denied" && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">{t("ntDenied")}</p>}
      {(state === "off" || state === "busy") && (
        <button type="button" className="btn-primary w-full justify-center" onClick={turnOn} disabled={state === "busy"} data-testid="push-on">
          {t("ntTurnOn")}
        </button>
      )}
      {state === "on" && (
        <div className="space-y-2">
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700" data-testid="push-is-on">✓ {t("ntOn")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={sendTest} data-testid="push-test">{t("ntTest")}</button>
            <button type="button" className="btn-secondary btn-sm" onClick={turnOff} data-testid="push-off">{t("ntTurnOff")}</button>
          </div>
        </div>
      )}
      {msg && <p className="text-sm text-muted" role="status">{msg}</p>}
    </div>
  );
}
