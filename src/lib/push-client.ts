"use client";

/** The browser side of web push, shared by the Alerts tile and the "turn on alerts" banner. */
export type PushSupport = "unsupported" | "needsHome" | "denied" | "off" | "on";

export const b64 = (s: string) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Can this phone get alerts, and are they on? (iPhone only shows alerts for a page added to the Home Screen.) */
export async function pushSupport(publicKey: string): Promise<PushSupport> {
  if (!publicKey) return "unsupported";
  const iphone = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const home = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
  if (iphone && !home) return "needsHome";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === "granted" ? "on" : "off";
  } catch {
    return "off";
  }
}

/** Ask the browser for permission and sign this phone up. Returns the new state; throws if the server could not be reached. */
export async function enablePush(publicKey: string, token?: string): Promise<"on" | "off" | "denied"> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? "denied" : "off";
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) }));
  const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), token }) });
  if (!res.ok) throw new Error("subscribe");
  return "on";
}
