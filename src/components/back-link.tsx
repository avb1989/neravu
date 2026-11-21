"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Goes back to the page the person came from (the payments list, the tenant, the dashboard); a link to `fallback` if there is no page before. */
export function BackLink({ fallback, className, children }: { fallback: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <a
      href={fallback}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (window.history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      {children}
    </a>
  );
}
