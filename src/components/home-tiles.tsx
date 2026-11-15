import Link from "next/link";
import { Icon } from "@/components/nav";
import type { NavIcon } from "@/lib/nav-items";

export type HomeTile = { href: string; title: string; icon: NavIcon; status?: string; needs?: boolean };

/** The owner's home as tiles, like the tenant's My PG page: one tile per area, with its answer written on it. */
export function HomeTiles({ tiles }: { tiles: HomeTile[] }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4" data-testid="home-tiles">
      {tiles.map((x) => (
        <Link
          key={x.href}
          href={x.href}
          className="card relative flex min-h-[4.5rem] min-w-0 items-center gap-2.5 overflow-hidden p-3 text-left transition hover:bg-brand-50 active:scale-[0.99]"
          data-testid={`home-tile-${x.href.slice(1).replaceAll(/[/?=]/g, "-")}`}
        >
          <span className="shrink-0 text-brand-700"><Icon name={x.icon} className="h-8 w-8" /></span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="block text-[15px] leading-tight font-semibold text-brand-900">{x.title}</span>
            {x.status && <span className="mt-0.5 block text-xs leading-snug font-normal text-muted">{x.status}</span>}
          </span>
          {x.needs && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-marigold-400" aria-hidden />}
        </Link>
      ))}
    </div>
  );
}

/** One search box on Home. It finds tenants by name, phone, room or ID. */
export function HomeSearch({ placeholder, label }: { placeholder: string; label: string }) {
  return (
    <form action="/tenants" role="search" className="mb-3 flex gap-2" data-testid="home-search">
      <input type="search" name="q" className="input min-w-0 flex-1" placeholder={placeholder} aria-label={placeholder} enterKeyHint="search" />
      <button type="submit" className="btn-primary shrink-0">{label}</button>
    </form>
  );
}
