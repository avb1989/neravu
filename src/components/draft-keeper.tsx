"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Keeps what was typed in a form on this phone for a day, so a phone call or a switch to WhatsApp
 * does not lose it. Put it inside the form. Only the named fields are kept (never ID numbers or photos),
 * and the draft is deleted when the form is sent.
 */
export function DraftKeeper({ id, fields }: { id: string; fields: string[] }) {
  const t = useT();
  const mark = useRef<HTMLSpanElement>(null);
  const [restored, setRestored] = useState(false);
  const key = `nv-draft-${id}`;

  useEffect(() => {
    const form = mark.current?.closest("form");
    if (!form) return;
    const els = (name: string) => Array.from(form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`));
    const read = () => {
      const out: Record<string, string> = {};
      for (const f of fields) {
        for (const el of els(f)) {
          if (el instanceof HTMLInputElement && el.type === "radio") {
            if (el.checked) out[f] = el.value;
          } else if (el.value) out[f] = el.value;
        }
      }
      return out;
    };
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const d = JSON.parse(raw) as { at: number; v: Record<string, string> };
        if (Date.now() - d.at > DAY) localStorage.removeItem(key);
        else {
          let any = false;
          for (const f of fields) {
            const v = d.v[f];
            if (!v) continue;
            for (const el of els(f)) {
              if (el instanceof HTMLInputElement && el.type === "radio") {
                if (el.value === v && !els(f).some((x) => x instanceof HTMLInputElement && x.checked)) { el.checked = true; any = true; }
              } else if (!el.value) { el.value = v; any = true; }
            }
          }
          if (any) setRestored(true);
        }
      }
    } catch {}
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          const v = read();
          if (Object.keys(v).length) localStorage.setItem(key, JSON.stringify({ at: Date.now(), v }));
          else localStorage.removeItem(key);
        } catch {}
      }, 400);
    };
    const done = () => { clearTimeout(timer); try { localStorage.removeItem(key); } catch {} };
    form.addEventListener("input", save);
    form.addEventListener("change", save);
    form.addEventListener("submit", done);
    return () => {
      clearTimeout(timer);
      form.removeEventListener("input", save);
      form.removeEventListener("change", save);
      form.removeEventListener("submit", done);
    };
  }, [key, fields]);

  function startFresh() {
    const form = mark.current?.closest("form");
    try { localStorage.removeItem(key); } catch {}
    if (form) {
      for (const f of fields) {
        form.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[name="${f}"]`).forEach((el) => {
          if (el instanceof HTMLInputElement && el.type === "radio") el.checked = false;
          else if (el instanceof HTMLSelectElement) el.selectedIndex = 0;
          else el.value = "";
        });
      }
    }
    setRestored(false);
  }

  return (
    <span ref={mark} className="col-span-full block empty:hidden">
      {restored && (
        <span role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
          {t("draftRestored")}
          <button type="button" onClick={startFresh} className="font-semibold underline">{t("draftClear")}</button>
        </span>
      )}
    </span>
  );
}
