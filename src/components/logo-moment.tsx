"use client";

import { useEffect, useRef, useState } from "react";

export type MomentKind = "added" | "collected" | "movedout";

const c = (x: number) => Math.min(1, Math.max(0, x));
const e = (x: number) => 1 - Math.pow(1 - c(x), 3);
const m = (a: number, b: number, k: number) => a + (b - a) * k;
/** Rises past its place and settles back (a small bounce). */
const bounce = (x: number) => {
  const k = c(x) - 1;
  return 1 + 2.7 * k * k * k + 1.7 * k * k;
};
const BX = [8.5, 14, 19.5];
const ROOF = "M7 15.5 L16 8 L25 15.5";
const TOTAL = 3800;
const HOLD = 500;

function rings(ms: number, at: number, cx: number, cy: number, col: string) {
  const out = [];
  for (const [i, d] of [0, 0.18].entries()) {
    const b = c((ms - at) / 800 - d);
    if (b > 0 && b < 1) out.push(<circle key={i} cx={cx} cy={cy} r={m(3, 13, e(b))} fill="none" stroke={col} strokeWidth={m(1.2, 0.1, b)} opacity={1 - b} />);
  }
  return out;
}
function sparks(ms: number, at: number, cx: number, cy: number) {
  const b = c((ms - at) / 900);
  if (b <= 0 || b >= 1) return null;
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + (i % 2 ? 0.2 : 0);
    const d = (9 + (i % 3) * 3) * e(b);
    return <circle key={i} cx={cx + Math.cos(a) * d} cy={cy + Math.sin(a) * d} r={(0.5 + (i % 3) * 0.18) * (1 - b * 0.6)} fill={["#ffaa33", "#fff", "#6ee7b7"][i % 3]} opacity={1 - b} />;
  });
}

/** The three small pictures. Each is drawn from the clock `ms` only, so it looks the same every time. */
function Scene({ kind, ms }: { kind: MomentKind; ms: number }) {
  const tile = e(ms / 450);
  const tileEl = <rect x="0" y="0" width="32" height="32" rx="9" fill="#0f4a40" stroke="rgba(255,255,255,.22)" strokeWidth=".5" opacity={tile} transform={`translate(16 16) scale(${m(0.85, 1, tile)}) translate(-16 -16)`} />;

  if (kind === "added") {
    // Two beds are already there. A new one rises into the empty place and settles with a bounce.
    const hop = Math.sin(c((ms - 1300) / 500) * Math.PI) * -1.6;
    const solid = (i: number) => e((ms - 300 - i * 150) / 350);
    const nb = c((ms - 900) / 700);
    const rise = bounce(nb);
    return (
      <>
        {tileEl}
        <g transform={`translate(0 ${hop})`}>
          <path d={ROOF} fill="none" stroke="#ffaa33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity={tile} />
        </g>
        {[0, 1].map((i) => (
          <rect key={i} x={BX[i]} y={18.5 + (1 - solid(i)) * 4} width="4" height="6" rx="1.4" fill="#fff" opacity={solid(i)} />
        ))}
        <rect x={BX[2]} y="18.5" width="4" height="6" rx="1.4" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" strokeDasharray="1.2 1" opacity={tile * (1 - nb)} />
        <rect x={BX[2]} y={m(30, 18.5, rise)} width="4" height="6" rx="1.4" fill="#6ee7b7" opacity={nb > 0 ? 1 : 0} />
        {rings(ms, 1450, BX[2] + 2, 21.5, "#6ee7b7")}
        {sparks(ms, 1450, BX[2] + 2, 21.5)}
      </>
    );
  }
  if (kind === "collected") {
    // All the beds turn green, one after another. A shine runs across the roof and sparks fly.
    const on = (i: number) => e((ms - 700 - i * 450) / 350);
    const sx = m(2, 30, c((ms - 2100) / 700));
    const shine = ms > 2100 && ms < 2800;
    return (
      <>
        {tileEl}
        <path d={ROOF} fill="none" stroke="#ffaa33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity={tile} />
        {shine && <path d={`M${sx - 2} 17 L${sx + 3} 7`} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".85" />}
        {BX.map((x, i) => (
          <rect key={i} x={x} y="18.5" width="4" height="6" rx="1.4" fill={`rgb(${m(255, 110, on(i))},${m(255, 231, on(i))},${m(255, 183, on(i))})`} opacity={i === 2 ? m(0.55, 1, on(i)) : 1} />
        ))}
        {rings(ms, 700 + 2 * 450 + 200, 16, 16, "#6ee7b7")}
        {sparks(ms, 2150, 16, 10)}
      </>
    );
  }
  // movedout: the last bed slips out to the side, the others settle, and the roof closes over the house gently.
  const slide = e((ms - 800) / 800);
  const settle = c((ms - 1700) / 900);
  const drop = (1 - bounce(settle)) * -2 + 1.2 * e((ms - 1700) / 500);
  return (
    <>
      {tileEl}
      <g transform={`translate(0 ${m(0, 1.2, e((ms - 1700) / 500)) + (settle > 0 && settle < 1 ? (1 - bounce(settle)) * 0 : 0)})`}>
        <path d={ROOF} fill="none" stroke="#ffaa33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity={tile} transform={`translate(0 ${drop - 1.2 * e((ms - 1700) / 500)})`} />
      </g>
      {[0, 1].map((i) => (
        <rect key={i} x={BX[i]} y="18.5" width="4" height="6" rx="1.4" fill="#fff" opacity={tile} />
      ))}
      <rect x={BX[2] + slide * 12} y="18.5" width="4" height="6" rx="1.4" fill="#fff" opacity={tile * (1 - e((ms - 900) / 700)) * 0.55} />
      {sparks(ms, 1750, 16, 14)}
    </>
  );
}

/**
 * A short full-screen moment drawn from the Neravu mark (the roof and the three beds). One moment per kind:
 * a bed joins, every bed turns green, a bed leaves. Tap to close; it closes by itself after a few seconds.
 */
export function LogoMoment({ kind, title, sub, onDone }: { kind: MomentKind; title: string; sub?: string; onDone: () => void }) {
  const [ms, setMs] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    try {
      navigator.vibrate?.(25);
    } catch {
      /* not every phone can buzz */
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const el = now - start;
      setMs(reduce ? TOTAL : Math.min(el, TOTAL));
      if (el < TOTAL + HOLD) raf = requestAnimationFrame(tick);
      else done.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const text = e((ms - 600) / 600);
  return (
    <div className="fixed inset-0 z-[100] flex cursor-pointer items-center justify-center bg-black/60 px-6" role="dialog" aria-modal="true" aria-live="polite" aria-label={title} onClick={() => onDone()} data-testid="logo-moment" data-kind={kind}>
      <div className="w-full max-w-xs rounded-3xl bg-[radial-gradient(circle_at_50%_30%,#14604f_0%,#0a2f29_70%)] px-6 pt-8 pb-7 text-center text-white shadow-2xl">
        <svg viewBox="-4 -4 40 40" className="mx-auto w-44" aria-hidden="true">
          <Scene kind={kind} ms={ms} />
        </svg>
        <div style={{ opacity: text, transform: `translateY(${(1 - text) * 6}px)` }}>
          <p className="mt-3 text-xl font-extrabold tracking-tight">{title}</p>
          {sub && <p className="mt-1 text-sm text-emerald-100/80">{sub}</p>}
        </div>
      </div>
    </div>
  );
}

/** Plays a moment once for `id` (remembered in this browser), then forgets it. */
export function MomentOnce({ kind, id, title, sub, clearCookie }: { kind: MomentKind; id: string; title: string; sub?: string; clearCookie?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (clearCookie) document.cookie = `${clearCookie}=; Max-Age=0; path=/`;
    const key = `nv-moment-${id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      /* private mode: it may play again, which is fine */
    }
    setShow(true);
  }, [id, clearCookie]);
  return show ? <LogoMoment kind={kind} title={title} sub={sub} onDone={() => setShow(false)} /> : null;
}
