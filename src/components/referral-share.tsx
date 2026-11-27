"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** The owner's link: share it on WhatsApp (opens their own WhatsApp) or copy it. */
export function ReferralShare({ link, message }: { link: string; message: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2" data-testid="referral-share">
      <p className="break-all rounded-xl bg-brand-50 px-3 py-2 font-mono text-sm text-brand-900" data-testid="referral-link">{link}</p>
      <div className="grid grid-cols-2 gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="btn-primary justify-center" data-testid="referral-wa">
          {t("refShareWa")}
        </a>
        <button
          type="button"
          className="btn-secondary justify-center"
          data-testid="referral-copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* the link is on screen to copy by hand */
            }
          }}
        >
          {copied ? t("refCopied") : t("refCopy")}
        </button>
      </div>
    </div>
  );
}
