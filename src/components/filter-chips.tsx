import Link from "next/link";

export type Chip = { key: string; label: string; n?: number | null; href: string; on: boolean };

/**
 * A row of filter buttons, the same on every list screen: the one picked is dark, the others are light, and each shows how many it holds.
 * They are plain links, so the choice lives in the address: nothing is remembered from the last visit, and a link can open a filter.
 */
export function FilterChips({ chips, label }: { chips: Chip[]; label: string }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label={label} data-testid="filters">
      {chips.map((c) => (
        <Link
          key={c.key}
          href={c.href}
          aria-current={c.on ? "true" : undefined}
          data-testid={`chip-${c.key}`}
          className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold ${c.on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`}
        >
          {c.label}
          {c.n ? ` ${c.n}` : ""}
        </Link>
      ))}
    </div>
  );
}
