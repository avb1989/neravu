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

export type HeroAction = { href: string; label: string; icon: NavIcon; primary?: boolean };

/**
 * The first card on the owner's Home: this month in one number with a progress bar, what is still to come, and the four things done
 * most often as round buttons. Caretakers get the buttons only (no money).
 */
export function HomeHero({ money, actions }: { money?: { title: string; received: string; of: string; pct: number; dues: string; duesHref: string }; actions: HeroAction[] }) {
  return (
    <section className="mb-3 overflow-hidden rounded-3xl bg-brand-700 text-white shadow-sm" data-testid="home-hero">
      {money && (
        <div className="p-4 pb-3">
          <p className="text-xs font-semibold tracking-wide text-brand-100 uppercase">{money.title}</p>
          <p className="mt-0.5 text-3xl font-bold tracking-tight" data-testid="hero-received">{money.received}</p>
          <p className="text-sm text-brand-100">{money.of}</p>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={money.pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-marigold-400" style={{ width: `${Math.max(2, Math.min(100, money.pct))}%` }} />
          </div>
          <Link href={money.duesHref} className="mt-2.5 inline-block rounded-full bg-white/15 px-3 py-1 text-sm font-semibold active:bg-white/25" data-testid="hero-dues">{money.dues}</Link>
        </div>
      )}
      <div className={`grid gap-1 bg-white/10 px-2 py-2.5 ${actions.length >= 4 ? "grid-cols-4" : "grid-cols-3"}`}>
        {actions.map((a) => (
          <Link key={a.href + a.label} href={a.href} className="flex flex-col items-center gap-1 rounded-2xl px-1 py-1.5 text-center text-xs leading-tight font-semibold active:bg-white/15" data-testid="hero-action">
            <span className={`flex h-11 w-11 items-center justify-center rounded-full ${a.primary ? "bg-marigold-400 text-brand-900" : "bg-white/15 text-white"}`}>
              <Icon name={a.icon} className="h-6 w-6" />
            </span>
            <span className="max-w-full">{a.label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
