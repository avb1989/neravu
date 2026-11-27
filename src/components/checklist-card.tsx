"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addChecklistPhoto, tickChecklist } from "@/app/actions/upkeep";
import { shrinkImage } from "@/lib/image";
import { useT } from "@/lib/i18n/client";

/** Today's (or this week's) ticks for one checklist. Each tap saves at once, for whoever is on duty. */
export function ChecklistCard({ id, items, done: initial, hasPhoto = false }: { id: string; items: string[]; done: string[]; hasPhoto?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [done, setDone] = useState(() => new Set(initial));
  const [, start] = useTransition();
  const [photo, setPhoto] = useState(hasPhoto);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const toggle = (item: string, checked: boolean) => {
    setDone((d) => {
      const n = new Set(d);
      if (checked) n.add(item);
      else n.delete(item);
      return n;
    });
    start(async () => {
      await tickChecklist(id, item, checked);
      router.refresh();
    });
  };
  const count = items.filter((i) => done.has(i)).length;
  return (
    <div className="space-y-2" data-testid="checklist">
      <div className="h-2 overflow-hidden rounded-full bg-canvas" aria-hidden>
        <div className="h-2 rounded-full bg-brand-600 transition-all" style={{ width: `${items.length ? (count / items.length) * 100 : 0}%` }} />
      </div>
      <p className="text-sm font-semibold text-brand-900" data-testid="ck-progress">
        {t("ckProgress", { done: count, total: items.length })}
      </p>
      {/* Every item ticked but no photo yet: the job on the Today list stays open until there is one. Say so, and give the button right here. */}
      {count === items.length && items.length > 0 && (
        <div className={`rounded-xl px-3 py-2.5 text-sm ${photo ? "bg-brand-50 text-brand-700" : "bg-marigold-100 text-brand-900"}`} data-testid="ck-photo">
          <p className="font-semibold">{photo ? `✓ ${t("ckPhotoDone")}` : t("ckPhotoHint")}</p>
          {!photo && (
            <>
              <button type="button" className="btn-primary btn-sm mt-2" disabled={busy} onClick={() => fileRef.current?.click()} data-testid="ck-add-photo">
                📷 {busy ? t("clReading") : t("ckAddPhoto")}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                data-testid="ck-photo-input"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setBusy(true);
                  setError("");
                  try {
                    const s = await shrinkImage(f);
                    const r = await addChecklistPhoto(id, s.base64);
                    if (r.error) setError(r.error === "gone" ? t("netError") : r.error);
                    else {
                      setPhoto(true);
                      router.refresh();
                    }
                  } catch {
                    setError(t("clErrPhoto"));
                  } finally {
                    setBusy(false);
                  }
                }}
              />
              {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
            </>
          )}
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
              <input type="checkbox" className="h-6 w-6 shrink-0" checked={done.has(item)} onChange={(e) => toggle(item, e.target.checked)} />
              <span className={`text-base ${done.has(item) ? "text-muted line-through" : "text-brand-900"}`}>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
