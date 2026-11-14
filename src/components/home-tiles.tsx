import Link from "next/link";
import { Icon } from "@/components/nav";
import type { NavIcon } from "@/lib/nav-items";
import { TILE_CLASS, TileLabel } from "@/components/ui";

export type HomeTile = { href: string; title: string; icon: NavIcon; status?: string; needs?: boolean };

/** The owner's home as tiles, like the tenant's My PG page: one tile per area, with its answer written on it. */
export function HomeTiles({ tiles }: { tiles: HomeTile[] }) {
  return (
    <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4" data-testid="home-tiles">
      {tiles.map((x) => (
        <Link key={x.href} href={x.href} className={`${TILE_CLASS} relative min-h-24 min-w-0`} data-testid={`home-tile-${x.href.slice(1).replaceAll("/", "-")}`}>
          <TileLabel icon={<Icon name={x.icon} className="h-8 w-8" />} title={x.title} hint={x.status} />
          {x.needs && <span className="absolute top-3 right-3 h-2.5 w-2.5 rounded-full bg-marigold-400" aria-hidden />}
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
