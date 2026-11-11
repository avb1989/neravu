"use client";

import { useState, useTransition } from "react";
import { checkWhatsApp, linkWhatsApp, type CheckLine } from "@/app/actions/wa-check";
import { AppIcon, Glyph } from "@/components/icons";

export function WaCheck() {
  const [lines, setLines] = useState<CheckLine[]>();
  const [pending, start] = useTransition();
  const [linked, setLinked] = useState<CheckLine>();
  const run = (send: boolean) => start(async () => setLines(await checkWhatsApp(send)));
  const link = () => start(async () => setLinked(await linkWhatsApp()));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={pending} onClick={() => run(false)}>
          {pending ? "Checking…" : "Check WhatsApp set-up"}
        </button>
        <button type="button" className="btn-secondary" disabled={pending} onClick={() => run(true)}>
          Check and send me a test message
        </button>
      </div>
      {lines && (
        <ul className="space-y-1.5 text-sm">
          {lines.map((l) => (
            <li key={l.label} className="flex gap-2">
              <span aria-hidden><AppIcon name={l.ok ? "checkcircle" : "xcircle"} className="h-4 w-4" /></span>
              <span>
                {l.label}
                {l.detail && <span className="block text-xs break-words text-muted">{l.detail}</span>}
                {l.fix === "link" && (
                  <button type="button" className="btn-primary mt-2" disabled={pending} onClick={link}>
                    Link it now
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {linked && (
        <p role="status" className="text-sm">
          <AppIcon name={linked.ok ? "checkcircle" : "xcircle"} className="mr-1 inline h-4 w-4 align-text-bottom" /> {linked.label}
          {linked.detail && <span className="block text-xs break-words text-muted">{linked.detail}</span>}
        </p>
      )}
    </div>
  );
}
