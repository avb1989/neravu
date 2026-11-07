import type { ReactNode } from "react";
import Link from "next/link";

/** One line of a drill-down: what it is, a small note under it, and the amount on the right. */
export function MRow({ label, sub, amount, href, tone, testid }: { label: ReactNode; sub?: ReactNode; amount: ReactNode; href?: string; tone?: "in" | "out"; testid?: string }) {
  const main = (
    <span className="min-w-0">
      <span className="block truncate font-medium text-brand-900">{label}</span>
      {sub ? <span className="block truncate text-xs text-muted">{sub}</span> : null}
    </span>
  );
  return (
    <li className={`flex items-center justify-between gap-3 py-2.5 text-sm ${href ? "row-click -mx-2 rounded-lg px-2" : ""}`} data-testid={testid}>
      {href ? (
        <Link href={href} className="row-link min-w-0 hover:underline">
          {main}
        </Link>
      ) : (
        main
      )}
      <span className={`shrink-0 font-semibold ${tone === "out" ? "text-red-700" : tone === "in" ? "text-brand-700" : ""}`}>{amount}</span>
    </li>
  );
}

/** A bold line that closes a list: "Total" and its amount. */
export function MTotal({ label, amount }: { label: ReactNode; amount: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 border-t-2 border-brand-900/20 py-3 text-base font-bold text-brand-900">
      <span>{label}</span>
      <span>{amount}</span>
    </li>
  );
}

/**
 * The proof under a number: the rows above add up to the same figure as the tile.
 * `rows` is what the rows add to, `tile` is what the dashboard shows. If they ever differ it says so loudly.
 */
export function AddsUp({ rows, tile, okText, badText }: { rows: number; tile: number; okText: string; badText: string }) {
  const ok = rows === tile;
  return (
    <p
      data-testid="adds-up"
      data-ok={ok ? "1" : "0"}
      data-rows={rows}
      data-tile={tile}
      className={`rounded-xl px-4 py-3 text-sm font-semibold ${ok ? "bg-brand-50 text-brand-700" : "bg-red-50 text-red-700"}`}
    >
      {ok ? "✓ " : "⚠ "}
      {ok ? okText : badText}
    </p>
  );
}

/** The big number at the top of a drill-down. */
export function MHero({ value, hint, tone }: { value: ReactNode; hint?: ReactNode; tone?: "good" | "warn" | "red" }) {
  const c = tone === "red" ? "bg-red-50 border-red-200" : tone === "warn" ? "bg-marigold-100/70 border-marigold-400/50" : "bg-brand-50 border-brand-100";
  return (
    <div className={`mb-4 rounded-2xl border p-4 ${c}`}>
      <p className="text-3xl font-bold tracking-tight text-brand-900" data-testid="m-hero">
        {value}
      </p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  );
}
