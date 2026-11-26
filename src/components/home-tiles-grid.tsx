"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/nav";
import type { NavIcon } from "@/lib/nav-items";
import { matchPeople, owing, score, wantsDues } from "@/lib/home-search";

export type HomeTile = { id: string; href: string; title: string; icon: NavIcon; status?: string; needs?: boolean; keywords?: string };
export type HomePerson = { id: string; name: string; phone: string; place: string; due?: number; dueLabel?: string };
/** A page that has no tile on Home but can be found by searching. */
export type HomePage = { href: string; title: string; icon: NavIcon; keywords?: string };

const HOLD_MS = 450;
const MOVE_TOLERANCE = 10;
const EDGE = 110; // px from the top or bottom of the screen where a dragged tile scrolls the page

/**
 * The tiles on Home.
 * - Tiles that need the person (a dot) come first; the rest follow. Within each group, the person's own order is kept.
 * - A long press on any tile starts arranging. While arranging the page still scrolls normally; a tile moves when it is dragged
 *   by its grip (or with the arrows), and dragging near the top or bottom edge scrolls the page. One button at the bottom, Done,
 *   saves and finishes. The order is saved for the person signed in.
 */
export function HomeTiles({
  tiles,
  defaultOrder,
  people = [],
  pages = [],
  labels,
}: {
  tiles: HomeTile[];
  defaultOrder: string[];
  people?: HomePerson[];
  pages?: HomePage[];
  labels: { hint: string; arranging: string; done: string; reset: string; earlier: string; later: string; drag: string; search: string; tenants: string; noMatch: string; allTenants: string; pages: string; owes: string; clear: string };
}) {
  const [q, setQ] = useState("");
  const searchBox = useRef<HTMLFormElement>(null);
  // The box sits below the summary card: the first letter typed brings it to the top of the screen, so the answers are in view.
  const hadQuery = useRef(false);
  useEffect(() => {
    const has = q.trim().length > 0;
    if (has && !hadQuery.current) searchBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    hadQuery.current = has;
  }, [q]);
  const byId = new Map(tiles.map((t) => [t.id, t]));
  const [order, setOrder] = useState<string[]>(tiles.map((t) => t.id));
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; fired: boolean }>({ timer: null, x: 0, y: 0, fired: false });
  const grid = useRef<HTMLDivElement>(null);
  const dragging = useRef<string | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const raf = useRef<number | null>(null);

  // New tiles from the server (a new feature, a role change) join the end of the person's order.
  useEffect(() => {
    setOrder((prev) => [...prev.filter((id) => byId.has(id)), ...tiles.map((t) => t.id).filter((id) => !prev.includes(id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.map((t) => t.id).join(",")]);

  // While a tile is being dragged with a finger, the page must not scroll under it (it scrolls at the edges instead).
  useEffect(() => {
    const el = grid.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      if (dragging.current) e.preventDefault();
    };
    el.addEventListener("touchmove", stop, { passive: false });
    return () => el.removeEventListener("touchmove", stop);
  }, []);

  const save = (next: string[]) => {
    fetch("/api/home-tiles", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next), keepalive: true }).catch(() => {});
  };
  const clearHold = () => {
    if (hold.current.timer) clearTimeout(hold.current.timer);
    hold.current.timer = null;
  };
  const moveTo = (id: string, targetId: string) => {
    if (id === targetId) return;
    setOrder((prev) => {
      const next = prev.filter((x) => x !== id);
      next.splice(next.indexOf(targetId) + (prev.indexOf(id) < prev.indexOf(targetId) ? 1 : 0), 0, id);
      return next;
    });
  };
  const step = (id: string, by: number) => {
    setOrder((prev) => {
      const i = prev.indexOf(id);
      const j = Math.min(prev.length - 1, Math.max(0, i + by));
      if (i === j) return prev;
      const next = [...prev];
      next.splice(i, 1);
      next.splice(j, 0, id);
      save(next);
      return next;
    });
  };

  // Follow the finger: place the dragged tile where it is, and scroll the page when it is near an edge.
  const follow = () => {
    const id = dragging.current;
    if (!id) {
      raf.current = null;
      return;
    }
    const { x, y } = pointer.current;
    if (y > window.innerHeight - EDGE) window.scrollBy(0, Math.min(18, (y - (window.innerHeight - EDGE)) / 4 + 4));
    else if (y < EDGE) window.scrollBy(0, -Math.min(18, (EDGE - y) / 4 + 4));
    const over = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-tile-id]");
    if (over?.dataset.tileId) moveTo(id, over.dataset.tileId);
    raf.current = requestAnimationFrame(follow);
  };
  const startDrag = (id: string, e: React.PointerEvent) => {
    dragging.current = id;
    setDragId(id);
    pointer.current = { x: e.clientX, y: e.clientY };
    if (raf.current === null) raf.current = requestAnimationFrame(follow);
  };
  const endDrag = () => {
    clearHold();
    if (dragging.current) {
      dragging.current = null;
      setDragId(null);
      setOrder((cur) => {
        save(cur);
        return cur;
      });
    }
  };

  // A long press on the tile itself starts arranging (and that same finger can carry on dragging).
  const onTileDown = (id: string) => (e: React.PointerEvent) => {
    if (editing || q.trim()) return; // while arranging, the tile body is for scrolling; the grip moves it
    hold.current = { timer: null, x: e.clientX, y: e.clientY, fired: false };
    hold.current.timer = setTimeout(() => {
      hold.current.fired = true;
      setEditing(true);
      startDrag(id, e);
      navigator.vibrate?.(25);
    }, HOLD_MS);
  };
  const onGripDown = (id: string) => (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    startDrag(id, e);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    pointer.current = { x: e.clientX, y: e.clientY };
    if (!dragging.current && hold.current.timer && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > MOVE_TOLERANCE) clearHold();
  };

  // Out of arranging, the tiles that need the person come first; their own order is kept within each group.
  const grouped = editing ? order : [...order.filter((id) => byId.get(id)?.needs), ...order.filter((id) => !byId.get(id)?.needs)];
  // Searching: only the tiles that do what was typed, best first; and the tenants whose name, number or room match.
  const query = q.trim();
  const shown = query
    ? grouped.map((id) => ({ id, s: score(byId.get(id)!, query) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.id)
    : grouped;
  // Other pages that answer it (no tile of their own), tenants by name, room, bed or number, and, for "who owes", the tenants with dues.
  const pageHits = query
    ? pages.map((p) => ({ p, s: score(p, query) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.p)
    : [];
  // When a page answers better than any tile (for example "electricity"), it goes above the tiles.
  const bestTile = query && shown.length ? Math.max(...shown.map((id) => score(byId.get(id)!, query))) : 0;
  const bestPage = pageHits.length ? Math.max(...pageHits.map((x) => score(x, query))) : 0;
  const pagesFirst = bestPage > bestTile;
  const owes = query && wantsDues(query) ? owing(people) : [];
  const found = query && !owes.length ? matchPeople(people, query) : [];
  const nothing = !!query && shown.length === 0 && found.length === 0 && pageHits.length === 0 && owes.length === 0;

  return (
    <div className={editing ? "mb-3 pb-24" : "mb-3"}>
      {!editing && (
        <form
          role="search"
          ref={searchBox}
          className="mb-3 scroll-mt-20"
          data-testid="home-search"
          onSubmit={(e) => {
            e.preventDefault();
            // Enter opens the one clear answer: a single tile, else the first tenant, else the tenant list searched.
            if (shown.length === 1 && !pageHits.length) window.location.href = byId.get(shown[0])!.href;
            else if (!shown.length && pageHits.length === 1 && !found.length) window.location.href = pageHits[0].href;
            else if (found.length) window.location.href = `/tenants/${found[0].id}`;
            else if (owes.length) window.location.href = `/tenants/${owes[0].id}`;
            else if (shown.length) window.location.href = byId.get(shown[0])!.href;
            else if (pageHits.length) window.location.href = pageHits[0].href;
            else if (query) window.location.href = `/tenants?q=${encodeURIComponent(query)}`;
          }}
        >
          <div className="relative">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="input w-full pr-11 [&::-webkit-search-cancel-button]:hidden"
              placeholder={labels.search}
              aria-label={labels.search}
              enterKeyHint="search"
              autoComplete="off"
              data-testid="home-search-input"
            />
            {q && (
              <button type="button" aria-label={labels.clear} data-testid="home-search-clear" className="absolute top-1/2 right-1 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-lg leading-none text-muted active:bg-canvas" onClick={() => setQ("")}>
                ×
              </button>
            )}
          </div>
        </form>
      )}
      {query && (owes.length > 0 || found.length > 0) && (
        <div className="card mb-3 p-2" data-testid={owes.length ? "search-owes" : "search-people"}>
          <p className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{owes.length ? labels.owes : labels.tenants}</p>
          <ul className="divide-y divide-line">
            {(owes.length ? owes : found).map((p) => (
              <li key={p.id}>
                <Link href={`/tenants/${p.id}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 active:bg-canvas">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-brand-900">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{p.place}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {p.dueLabel && <span className="rounded-full bg-marigold-100 px-2 py-0.5 text-xs font-bold text-marigold-700">{p.dueLabel}</span>}
                    <span aria-hidden className="text-muted">›</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {nothing && (
        <div className="card mb-3 p-4 text-sm" data-testid="search-none">
          <p className="text-muted">{labels.noMatch}</p>
          <Link href={`/tenants?q=${encodeURIComponent(query)}`} className="mt-2 inline-block font-semibold text-brand-700 underline">
            {labels.allTenants}
          </Link>
        </div>
      )}
      {query && pagesFirst && pageHits.length > 0 && (
        <div className="card mb-3 p-2" data-testid="search-pages">
          <p className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{labels.pages}</p>
          <ul className="divide-y divide-line">
            {pageHits.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="flex items-center gap-3 rounded-lg px-2 py-2.5 active:bg-canvas">
                  <span className="shrink-0 text-brand-700"><Icon name={p.icon} className="h-6 w-6" /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-brand-900">{p.title}</span>
                  <span aria-hidden className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div
        ref={grid}
        className={`grid grid-cols-2 gap-2 select-none sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 [-webkit-touch-callout:none] ${editing ? "auto-rows-[9rem]" : "auto-rows-[6.5rem]"}`}
        data-testid="home-tiles"
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onContextMenu={(e) => e.preventDefault()}
      >
        {shown.map((id) => {
          const x = byId.get(id);
          if (!x) return null;
          const lifted = dragId === id;
          const cls = `card relative flex h-full min-w-0 items-center gap-2.5 overflow-hidden p-3 text-left transition ${
            lifted ? "z-10 scale-105 pb-10 shadow-lg ring-2 ring-brand-500" : editing ? "pb-10 ring-1 ring-brand-200" : "hover:bg-brand-50 active:scale-[0.99]"
          }`;
          return (
            <div key={id} data-tile-id={id} data-needs={x.needs ? "1" : undefined} className={`relative h-full ${editing && !lifted ? "animate-[wiggle_0.35s_ease-in-out_infinite_alternate]" : ""}`} onPointerDown={onTileDown(id)}>
              <Link
                href={x.href}
                className={cls}
                draggable={false}
                data-testid={`home-tile-${id}`}
                onClick={(e) => {
                  // A long press, or any tap while arranging, never opens the tile.
                  if (editing || hold.current.fired) {
                    e.preventDefault();
                    hold.current.fired = false;
                  }
                }}
              >
                <span className="shrink-0 text-brand-700">
                  <Icon name={x.icon} className="h-8 w-8" />
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="line-clamp-2 block text-[15px] leading-tight font-semibold text-brand-900">{x.title}</span>
                  {x.status && <span className="mt-0.5 line-clamp-2 block text-xs leading-snug font-normal text-muted">{x.status}</span>}
                </span>
                {x.needs && !editing && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-marigold-400" aria-hidden />}
              </Link>
              {editing && (
                <span className="absolute inset-x-1 bottom-1 flex items-center justify-between">
                  <span
                    role="button"
                    tabIndex={-1}
                    aria-label={`${labels.drag}: ${x.title}`}
                    data-testid={`tile-grip-${id}`}
                    className="grid h-8 w-10 cursor-grab touch-none place-items-center rounded-full bg-brand-600 text-base leading-none text-white shadow active:cursor-grabbing"
                    onPointerDown={onGripDown(id)}
                  >
                    ⠿
                  </span>
                  <span className="flex gap-1">
                    <button type="button" className="grid h-8 w-8 place-items-center rounded-full bg-white text-sm shadow ring-1 ring-line" aria-label={`${labels.earlier}: ${x.title}`} data-testid={`tile-earlier-${id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => step(id, -1)}>
                      ‹
                    </button>
                    <button type="button" className="grid h-8 w-8 place-items-center rounded-full bg-white text-sm shadow ring-1 ring-line" aria-label={`${labels.later}: ${x.title}`} data-testid={`tile-later-${id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => step(id, 1)}>
                      ›
                    </button>
                  </span>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {query && !pagesFirst && pageHits.length > 0 && (
        <div className="card mt-3 p-2" data-testid="search-pages">
          <p className="px-2 pt-1 pb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{labels.pages}</p>
          <ul className="divide-y divide-line">
            {pageHits.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="flex items-center gap-3 rounded-lg px-2 py-2.5 active:bg-canvas">
                  <span className="shrink-0 text-brand-700"><Icon name={p.icon} className="h-6 w-6" /></span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-brand-900">{p.title}</span>
                  <span aria-hidden className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!editing && !query && <p className="mt-2 text-center text-xs text-muted" data-testid="arrange-hint">{labels.hint}</p>}
      {editing && (
        // Always within reach, wherever the page is scrolled: one button finishes.
        <div className="fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-brand-900 p-2 pl-4 text-sm text-white shadow-xl lg:bottom-6" data-testid="arrange-bar">
          <span className="min-w-0 flex-1 leading-tight">{labels.arranging}</span>
          <button
            type="button"
            className="rounded-xl px-3 py-2 font-semibold text-brand-100 active:bg-white/10"
            data-testid="arrange-reset"
            onClick={() => {
              const next = [...defaultOrder.filter((id) => byId.has(id)), ...order.filter((id) => !defaultOrder.includes(id))];
              setOrder(next);
              save([]);
            }}
          >
            {labels.reset}
          </button>
          <button
            type="button"
            className="rounded-xl bg-marigold-400 px-5 py-2.5 text-base font-bold text-brand-900 active:scale-95"
            data-testid="arrange-done"
            onClick={() => {
              save(order);
              setEditing(false);
            }}
          >
            {labels.done}
          </button>
        </div>
      )}
    </div>
  );
}
