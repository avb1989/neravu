"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIcon, NavItem } from "@/lib/nav-items";
import { AppIcon, WhatsAppIcon } from "@/components/icons";
import { useT } from "@/lib/i18n/client";

/** A navigation icon: one from the Neravu set, or WhatsApp's own mark. */
export function Icon({ name, className = "h-5 w-5" }: { name: NavIcon; className?: string }) {
  return name === "whatsapp" ? <WhatsAppIcon className={className} /> : <AppIcon name={name} className={className} />;
}

function useActive() {
  const path = usePathname();
  return (href: string) => path === href || path.startsWith(href + "/");
}

export function SideNav({ items }: { items: NavItem[] }) {
  const isActive = useActive();
  const t = useT();
  return (
    <nav className="space-y-1">
      {items.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
            isActive(n.href) ? "bg-brand-600 text-white" : "text-brand-100 hover:bg-brand-600/50 hover:text-white"
          }`}
        >
          <Icon name={n.icon} />
          {t(n.key)}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const isActive = useActive();
  const t = useT();
  return (
    <nav
      className="no-print fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      data-testid="bottom-nav"
    >
      {items.map((n) => {
        const on = isActive(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 px-1 pt-1.5 pb-1.5 text-[11px] leading-tight font-semibold transition active:scale-95 ${on ? "text-brand-700" : "text-brand-700/70"}`}
          >
            <span className={`flex h-8 w-14 items-center justify-center rounded-full transition ${on ? "bg-brand-100" : ""}`}>
              <Icon name={n.icon} className="h-6 w-6" />
            </span>
            <span className="max-w-full truncate">{t(n.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
