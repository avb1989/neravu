"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { firstWeekVisible } from "@/lib/first-week";

export type GuideJob = { href: string; title: string; hint: string };

/**
 * A short card on Home for the first week of daily work: the three jobs to do each day, one tap each.
 * Owners are set up by hand before they start, so this is about running the PG, not about setting it up.
 */
export function FirstWeekGuide({ id, title, sub, jobs, doneLabel }: { id: string; title: string; sub: string; jobs: GuideJob[]; doneLabel: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const keyStart = `nv-fw-start-${id}`;
    const keyDone = `nv-fw-done-${id}`;
    let started: number | null = null;
    let dismissed = false;
    try {
      const s = localStorage.getItem(keyStart);
      started = s ? Number(s) : null;
      dismissed = localStorage.getItem(keyDone) === "1";
      if (started === null) localStorage.setItem(keyStart, String(Date.now()));
    } catch {
      /* private mode: the card is shown every time, which is fine */
    }
    setShow(firstWeekVisible(started, Date.now(), dismissed));
  }, [id]);
  if (!show) return null;
  return (
    <section className="mb-4 rounded-2xl border border-brand-200 bg-brand-50 p-4" data-testid="first-week-guide" aria-label={title}>
      <h2 className="text-base font-bold text-brand-900">{title}</h2>
      <p className="mt-0.5 text-sm text-muted">{sub}</p>
      <ol className="mt-3 space-y-2">
        {jobs.map((j, i) => (
          <li key={j.href}>
            <Link href={j.href} className="flex min-h-12 items-start gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-line hover:bg-brand-50">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white" aria-hidden="true">{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-base font-semibold text-brand-900">{j.title}</span>
                <span className="block text-sm text-muted">{j.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <button
        type="button"
        className="mt-3 min-h-11 text-sm font-semibold text-brand-600 underline"
        onClick={() => {
          try {
            localStorage.setItem(`nv-fw-done-${id}`, "1");
          } catch {
            /* ignore */
          }
          setShow(false);
        }}
      >
        {doneLabel}
      </button>
    </section>
  );
}
