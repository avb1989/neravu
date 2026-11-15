"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/nav";
import type { NavIcon } from "@/lib/nav-items";

export type HomeTile = { id: string; href: string; title: string; icon: NavIcon; status?: string; needs?: boolean };

const HOLD_MS = 450;
const MOVE_TOLERANCE = 10;

/**
 * The tiles on Home. A long press on any tile starts "arrange" mode: drag a tile to a new place (or use the arrows),
 * then tap Done. The order is saved for the person signed in, so each owner or caretaker sees their own first.
 */
export function HomeTiles({ tiles, defaultOrder, labels }: { tiles: HomeTile[]; defaultOrder: string[]; labels: { hint: string; arranging: string; done: string; reset: string; earlier: string; later: string } }) {
  const byId = new Map(tiles.map((t) => [t.id, t]));
  const [order, setOrder] = useState<string[]>(tiles.map((t) => t.id));
  const [editing, setEditing] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const hold = useRef<{ timer: ReturnType<typeof setTimeout> | null; x: number; y: number; id: string | null; fired: boolean }>({ timer: null, x: 0, y: 0, id: null, fired: false });
  const grid = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  // New tiles from the server (a new feature, a role change) join the end of the saved order.
  useEffect(() => {
    setOrder((prev) => [...prev.filter((id) => byId.has(id)), ...tiles.map((t) => t.id).filter((id) => !prev.includes(id))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles.map((t) => t.id).join(",")]);

  // While a tile is being dragged with a finger, the page must not scroll.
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

  const onPointerDown = (id: string) => (e: React.PointerEvent) => {
    hold.current = { timer: null, x: e.clientX, y: e.clientY, id, fired: false };
    if (editing) {
      dragging.current = true;
      setDragId(id);
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      return;
    }
    hold.current.timer = setTimeout(() => {
      hold.current.fired = true;
      dragging.current = true;
      setEditing(true);
      setDragId(id);
      navigator.vibrate?.(25);
    }, HOLD_MS);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) {
      if (hold.current.timer && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > MOVE_TOLERANCE) clearHold();
      return;
    }
    const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-tile-id]");
    const target = over?.dataset.tileId;
    if (dragId && target) moveTo(dragId, target);
  };
  const onPointerUp = () => {
    clearHold();
    if (dragging.current) {
      dragging.current = false;
      setDragId(null);
      setOrder((cur) => {
        save(cur);
        return cur;
      });
    }
  };

  return (
    <div className="mb-3">
      {editing && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900" data-testid="arrange-bar">
          <span className="font-semibold">{labels.arranging}</span>
          <span className="flex gap-2">
            <button
              type="button"
              className="btn-secondary btn-sm"
              data-testid="arrange-reset"
              onClick={() => {
                const next = [...defaultOrder.filter((id) => byId.has(id)), ...order.filter((id) => !defaultOrder.includes(id))];
                setOrder(next);
                save([]);
              }}
            >
              {labels.reset}
            </button>
            <button type="button" className="btn-primary btn-sm" data-testid="arrange-done" onClick={() => setEditing(false)}>
              {labels.done}
            </button>
          </span>
        </div>
      )}
      <div
        ref={grid}
        className={`grid grid-cols-2 gap-2 select-none sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 [-webkit-touch-callout:none] ${editing ? "touch-none" : ""}`}
        data-testid="home-tiles"
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        {order.map((id) => {
          const x = byId.get(id);
          if (!x) return null;
          const lifted = dragId === id;
          const inner = (
            <>
              <span className="shrink-0 text-brand-700">
                <Icon name={x.icon} className="h-8 w-8" />
              </span>
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="block text-[15px] leading-tight font-semibold text-brand-900">{x.title}</span>
                {x.status && <span className="mt-0.5 block text-xs leading-snug font-normal text-muted">{x.status}</span>}
              </span>
              {x.needs && !editing && <span className="absolute top-2 right-2 h-2.5 w-2.5 rounded-full bg-marigold-400" aria-hidden />}
            </>
          );
          const cls = `card relative flex min-h-[4.5rem] min-w-0 items-center gap-2.5 overflow-hidden p-3 text-left transition ${
            lifted ? "z-10 scale-105 pb-10 shadow-lg ring-2 ring-brand-500" : editing ? "animate-[wiggle_0.35s_ease-in-out_infinite_alternate] pb-10 ring-1 ring-brand-200" : "hover:bg-brand-50 active:scale-[0.99]"
          }`;
          return (
            <div key={id} data-tile-id={id} className="relative" onPointerDown={onPointerDown(id)}>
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
                {inner}
              </Link>
              {editing && (
                <span className="absolute right-1 bottom-1 flex gap-1">
                  <button type="button" className="grid h-7 w-7 place-items-center rounded-full bg-white text-sm shadow ring-1 ring-line" aria-label={`${labels.earlier}: ${x.title}`} data-testid={`tile-earlier-${id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => step(id, -1)}>
                    ‹
                  </button>
                  <button type="button" className="grid h-7 w-7 place-items-center rounded-full bg-white text-sm shadow ring-1 ring-line" aria-label={`${labels.later}: ${x.title}`} data-testid={`tile-later-${id}`} onPointerDown={(e) => e.stopPropagation()} onClick={() => step(id, 1)}>
                    ›
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {!editing && <p className="mt-2 text-center text-xs text-muted" data-testid="arrange-hint">{labels.hint}</p>}
    </div>
  );
}
