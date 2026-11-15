"use client";

import Link from "next/link";
import { SheetButton } from "@/components/sheet";

/** On a phone the secondary actions of a screen live behind one button, as a list of big rows. */
export function ActionsSheet({ label, title, items, className = "btn-secondary md:hidden" }: { label: string; title: string; items: { href: string; label: string }[]; className?: string }) {
  return (
    <SheetButton label={label} title={title} className={className} testid="more-actions">
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex min-h-12 items-center justify-between gap-3 py-2 text-base font-semibold text-brand-900 active:bg-canvas">
              {i.label}
              <span aria-hidden className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
    </SheetButton>
  );
}
