"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { NavItem } from "@/lib/nav-items";
import { useT } from "@/lib/i18n/client";
import { Logo } from "@/components/logo";
import { hasPageBehind } from "@/lib/nav-history";

/** The screens of the bottom bar: they show the logo (Home) or their own name, never a back arrow. */
// Home is the only top screen now that the tiles replace the bottom tabs: every other screen has a back arrow.
const ROOTS = ["/dashboard"];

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
    <header className="no-print @container sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-brand-700 bg-brand-600 text-white px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] backdrop-blur lg:hidden" data-testid="app-bar">
      {isRoot ? (
        <Link href="/dashboard">
          <Logo light />
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => (hasPageBehind(window.history.state) ? router.back() : router.push(area?.href ?? "/dashboard"))}
          className="-ml-1 flex min-w-0 items-center gap-1 rounded-lg px-1 py-1.5 text-white active:bg-white/10"
          aria-label={t("tileBack")}
          data-testid="app-back"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 5l-7 7 7 7" />
          </svg>
          <span className="truncate text-lg font-bold">{title || t("tileBack")}</span>
        </button>
      )}
      <div className="flex shrink-0 items-center gap-1">
        {path !== "/dashboard" && (
          <Link href="/dashboard" className="grid h-10 w-10 place-items-center rounded-full text-white active:bg-white/10" aria-label={t("navDashboard")} data-testid="app-home">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 11.5 12 4l9 7.5" />
              <path d="M5.5 10v9.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V10" />
            </svg>
          </Link>
        )}
        {right}
      </div>
    </header>
  );
}
