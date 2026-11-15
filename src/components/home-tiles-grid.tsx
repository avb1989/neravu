"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/nav";
import type { NavIcon } from "@/lib/nav-items";

export type HomeTile = { id: string; href: string; title: string; icon: NavIcon; status?: string; needs?: boolean };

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
export function HomeTiles({ tiles, defaultOrder, labels }: { tiles: HomeTile[]; defaultOrder: string[]; labels: { hint: string; arranging: string; done: string; reset: string; earlier: string; later: string; drag: string } }) {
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
    if (editing) return; // while arranging, the tile body is for scrolling; the grip moves it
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
  const shown = editing ? order : [...order.filter((id) => byId.get(id)?.needs), ...order.filter((id) => !byId.get(id)?.needs)];

  return (
    <div className={editing ? "mb-3 pb-24" : "mb-3"}>
      <div
        ref={grid}
        className="grid grid-cols-2 gap-2 select-none sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 [-webkit-touch-callout:none]"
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
          const cls = `card relative flex min-h-[4.5rem] min-w-0 items-center gap-2.5 overflow-hidden p-3 text-left transition ${
            lifted ? "z-10 scale-105 pb-10 shadow-lg ring-2 ring-brand-500" : editing ? "pb-10 ring-1 ring-brand-200" : "hover:bg-brand-50 active:scale-[0.99]"
          }`;
          return (
            <div key={id} data-tile-id={id} data-needs={x.needs ? "1" : undefined} className={`relative ${editing && !lifted ? "animate-[wiggle_0.35s_ease-in-out_infinite_alternate]" : ""}`} onPointerDown={onTileDown(id)}>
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
                  <span className="block text-[15px] leading-tight font-semibold text-brand-900">{x.title}</span>
                  {x.status && <span className="mt-0.5 block text-xs leading-snug font-normal text-muted">{x.status}</span>}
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
      {!editing && <p className="mt-2 text-center text-xs text-muted" data-testid="arrange-hint">{labels.hint}</p>}
      {editing && (
        // Always within reach, wherever the page is scrolled: one button finishes.
        <div className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-brand-900 p-2 pl-4 text-sm text-white shadow-xl lg:bottom-6" data-testid="arrange-bar">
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
