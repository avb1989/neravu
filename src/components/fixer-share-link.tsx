"use client";

import { useT } from "@/lib/i18n/client";

export function FixerShareLink({ token, phone }: { token: string | null; phone: string | null }) {
  const T = useT();
  if (!token) return null;
  const share = () => {
    const url = typeof window !== "undefined" ? window.location.origin + "/fix/" + token : "";
    if (!url) return;
    const text = T("mtWorkOrderMsg", { url });
    if (phone) window.open("https://wa.me/" + phone.replace(/\D/g, "") + "?text=" + encodeURIComponent(text), "_blank", "noopener,noreferrer");
    else void navigator.clipboard?.writeText(url);
  };
  return <button type="button" className="mt-2 text-sm font-semibold text-brand-700 underline" onClick={share}>{phone ? T("mtSendFixerWa") : T("mtCopyFixerLink")}</button>;
}
