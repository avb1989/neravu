"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { NavItem } from "@/lib/nav-items";
import { useT } from "@/lib/i18n/client";
import { Logo } from "@/components/logo";

/** The screens of the bottom bar: they show the logo (Home) or their own name, never a back arrow. */
const ROOTS = ["/dashboard", "/tenants", "/payments", "/expenses", "/more"];

/**
 * The top bar of the phone app. On a main screen it shows the logo or the area's name; one level deeper it shows a back arrow and
 * the name of the area, like an app's navigation bar. The bell and the language button stay on the right.
 */
export function AppBar({ items, right }: { items: NavItem[]; right: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const t = useT();
  const isRoot = ROOTS.includes(path);
  // The area this screen belongs to: the longest menu entry its address starts with.
  const area = [...items].sort((a, b) => b.href.length - a.href.length).find((n) => path === n.href || path.startsWith(n.href + "/"));
  const title = path === "/more" ? t("navMore") : area ? t(area.key) : "";
  return (
    <header className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-white/90 px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur lg:hidden" data-testid="app-bar">
      {path === "/dashboard" || !title ? (
        <Link href="/dashboard">
          <Logo />
        </Link>
      ) : isRoot ? (
        <h1 className="truncate px-1 text-lg font-bold text-brand-900">{title}</h1>
      ) : (
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push(area?.href ?? "/dashboard"))}
          className="-ml-1 flex min-w-0 items-center gap-1 rounded-lg px-1 py-1.5 text-brand-900 active:bg-brand-50"
          aria-label={t("tileBack")}
          data-testid="app-back"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
          <span className="truncate text-lg font-bold">{title}</span>
        </button>
      )}
      <div className="flex shrink-0 items-center gap-1">{right}</div>
    </header>
  );
}
