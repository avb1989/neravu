"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { hasPageBehind } from "@/lib/nav-history";
import { useT } from "@/lib/i18n/client";

/**
 * Back: goes to the page the person was just on, however they got here (the dashboard, a list, another screen). If they opened this page
 * fresh (a link, a bookmark), there is no app page behind it, so it goes to `fallback`, the page's own parent. Still a real link, so
 * opening it in a new tab or with no script works.
 */
export function BackLink({ fallback, className, children }: { fallback: string; className?: string; children?: ReactNode }) {
  const router = useRouter();
  const t = useT();
  return (
    <a
      href={fallback}
      className={className}
      data-testid="back-link"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (hasPageBehind(window.history.state)) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      {children ?? <>← {t("tileBack")}</>}
    </a>
  );
}
