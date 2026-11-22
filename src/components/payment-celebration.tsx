"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

type P = [number, number];
// The roof of the Neravu mark, and the same three points bent into a tick. The roof turns into the tick, and back again.
const ROOF: [P, P, P] = [[7, 15.5], [16, 8], [25, 15.5]];
const TICK: [P, P, P] = [[9.2, 16.4], [13.6, 20.8], [22.6, 11.2]];
const AMBER: [number, number, number] = [255, 170, 51];
const GREEN: [number, number, number] = [22, 150, 90];

// About 6 seconds in all: 5.3 s of movement, then a short hold on the logo. Shorten these numbers to speed it up.
const T = { roofIn: 500, toTick: 600, tickHold: 1900, toRoof: 700, bedsIn: 600, sign: 1000 };
const HOLD = 700;
const AT_TICK = T.roofIn;
const AT_HOLD_END = AT_TICK + T.toTick + T.tickHold;
const AT_ROOF = AT_HOLD_END + T.toRoof;
const AT_BEDS = AT_ROOF + T.bedsIn;
const TOTAL = AT_BEDS + T.sign;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpPts = (a: [P, P, P], b: [P, P, P], k: number): [P, P, P] => a.map((p, i) => [mix(p[0], b[i][0], k), mix(p[1], b[i][1], k)] as P) as [P, P, P];
const rgb = (c: [number, number, number]) => `rgb(${c.map(Math.round).join(",")})`;

// Small pieces that fly out when the tick lands. Fixed numbers so the picture is the same every time.
const SPARKS = Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2 + (i % 2 ? 0.2 : 0), d: 13 + (i % 3) * 3.2, r: 0.55 + (i % 4) * 0.18, c: i % 3 === 0 ? "#ffaa33" : i % 3 === 1 ? "#ffffff" : "#6ee7b7" }));

/**
 * Full-screen "payment done" moment, shown only when every check on the screenshot matched.
 * The roof of the Neravu mark becomes a tick, the tick bends back into the roof, three beds
 * rise under it, and the mark is left on screen as the sign-off. It lasts about 6 seconds. Tap to skip.
 */
export function PaymentCelebration({ amount, who, onDone }: { amount: string; who: string; onDone: () => void }) {
  const t = useT();
  const [ms, setMs] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    try {
      navigator.vibrate?.([30, 40, 30]);
    } catch {
      /* not every phone can buzz */
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const el = now - start;
      // Reduced motion: no movement, just the tick and then the mark.
      setMs(reduce ? (el < 3000 ? AT_TICK + T.toTick + 100 : TOTAL) : Math.min(el, TOTAL));
      if (el < TOTAL + HOLD) raf = requestAnimationFrame(tick);
      else done.current();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  // Shape of the roof/tick line at this moment.
  const toTick = ease((ms - AT_TICK) / T.toTick);
  const toRoof = ease((ms - AT_HOLD_END) / T.toRoof);
  const k = ms < AT_HOLD_END ? toTick : 1 - toRoof; // 0 = roof, 1 = tick
  const pts = lerpPts(ROOF, TICK, k);
  const d = `M${pts[0][0]} ${pts[0][1]} L${pts[1][0]} ${pts[1][1]} L${pts[2][0]} ${pts[2][1]}`;
  const draw = ease(ms / T.roofIn);
  const disc = ms < AT_HOLD_END ? ease((ms - AT_TICK) / (T.toTick * 0.8)) : 1 - toRoof;
  const burst = clamp((ms - AT_TICK - T.toTick * 0.6) / 900);
  const stroke = rgb([mix(AMBER[0], GREEN[0], k), mix(AMBER[1], GREEN[1], k), mix(AMBER[2], GREEN[2], k)]);
  const tile = ease((ms - AT_ROOF + 150) / 600);
  const bed = (i: number) => ease((ms - AT_ROOF - i * 110) / 380);
  const sign = ease((ms - AT_BEDS) / T.sign);
  const showMoney = ms < AT_HOLD_END + 150;

  return (
    <div
      className="fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_38%,#14604f_0%,#0a2f29_55%,#051a17_100%)] px-6 text-white"
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label={t("pcTitle")}
      onClick={() => onDone()}
      data-testid="payment-celebration"
    >
      <svg viewBox="-6 -6 44 44" className="w-[min(74vw,22rem)]" aria-hidden="true">
        {/* The mark's tile appears at the end, around the roof and the beds. */}
        <rect width="32" height="32" rx="9" fill="#0f4a40" opacity={tile} stroke="rgba(255,255,255,.22)" strokeWidth=".5" />
        {/* Two rings and a few sparks when the tick lands. */}
        {[0, 0.18].map((delay, i) => {
          const b = clamp((burst - delay) / (1 - delay));
          return b > 0 && b < 1 ? <circle key={i} cx="16" cy="16" r={mix(9, 24, ease(b))} fill="none" stroke="#6ee7b7" strokeWidth={mix(1.4, 0.1, b)} opacity={1 - b} /> : null;
        })}
        {burst > 0 && burst < 1 &&
          SPARKS.map((s, i) => (
            <circle key={i} cx={16 + Math.cos(s.a) * s.d * ease(burst)} cy={16 + Math.sin(s.a) * s.d * ease(burst)} r={s.r * (1 - burst * 0.6)} fill={s.c} opacity={1 - burst} />
          ))}
        <circle cx="16" cy="16" r={11.5 * disc} fill="#ffffff" />
        <path d={d} fill="none" stroke={stroke} strokeWidth={mix(2.6, 3.1, k)} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw} />
        {[0, 1, 2].map((i) => (
          <rect key={i} x={[8.5, 14, 19.5][i]} y={18.5 + (1 - bed(i)) * 5} width="4" height="6" rx="1.4" fill="#fff" opacity={bed(i) * (i === 2 ? 0.55 : 1)} />
        ))}
      </svg>

      <div className="relative mt-6 h-28 w-full max-w-sm text-center">
        <div className="absolute inset-x-0 top-0" style={{ opacity: showMoney ? 1 : 0, transition: "opacity .35s", transform: `translateY(${showMoney ? 0 : -6}px)` }}>
          <p className="text-lg font-semibold text-emerald-100">{t("pcTitle")}</p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight" data-testid="celebration-amount">{amount}</p>
          <p className="mt-2 text-sm text-emerald-100/80">{t("pcSub", { name: who })}</p>
        </div>
        <div className="absolute inset-x-0 top-2" style={{ opacity: sign, transform: `translateY(${(1 - sign) * 8}px)` }}>
          <p className="text-2xl font-bold tracking-[0.3em] pl-[0.3em]">neravu</p>
        </div>
      </div>
    </div>
  );
}
