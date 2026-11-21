"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { LIST_TYPES, THING_TYPES, type LastDone } from "@/lib/things";
import { setupThings, skipSetup } from "@/app/actions/maintenance";
import type { MsgKey } from "@/lib/i18n";

/**
 * "What does your PG have?": tap the things, say roughly when each was last done, and everything is set up
 * at once with the usual gaps. Things already set up show as added.
 */
export function SetupPicker({ haveKinds, haveLists, properties }: { haveKinds: string[]; haveLists: string[]; properties: { id: string; name: string }[] }) {
  const t = useT();
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<Record<string, LastDone>>({});
  const [pid, setPid] = useState(properties.length === 1 ? properties[0].id : "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = (k: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const things = THING_TYPES.filter((x) => picked.has(x.key));
  const lists = LIST_TYPES.filter((x) => picked.has(x.key));
  const count = things.length + lists.length;
  const tile = (key: string, icon: string, label: string, added: boolean) => (
    <button
      key={key}
      type="button"
      disabled={added}
      aria-pressed={picked.has(key)}
      onClick={() => toggle(key)}
      data-testid={`pick-${key}`}
      className={`grid min-h-20 place-items-center gap-1 rounded-2xl border-2 p-2 text-center text-sm font-semibold ${
        added ? "border-line bg-canvas text-muted" : picked.has(key) ? "border-brand-600 bg-brand-50 text-brand-900" : "border-line bg-white text-brand-900"
      }`}
    >
      <span className="text-2xl">{icon}</span>
      <span>{label}</span>
      {added && <span className="text-xs">{t("mtAdded")}</span>}
    </button>
  );
  const LASTS: LastDone[] = ["month", "quarter", "longer", "unsure"];
  return (
    <div className="max-w-2xl space-y-5">
      {properties.length > 1 && (
        <label className="block max-w-sm">
          <span className="label">{t("propertyLabel")}</span>
          <select className="input" value={pid} onChange={(e) => setPid(e.target.value)}>
            <option value="">{t("svcAllPgs")}</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {THING_TYPES.map((x) => tile(x.key, x.icon, t(x.label as MsgKey), haveKinds.includes(x.key)))}
        {LIST_TYPES.map((x) => tile(x.key, x.icon, t(x.label as MsgKey), haveLists.includes(t(x.label as MsgKey))))}
      </div>
      {things.some((x) => x.every > 0) && (
        <section className="space-y-2">
          <h2 className="font-semibold text-brand-900">{t("mtWhenLast")}</h2>
          {things
            .filter((x) => x.every > 0)
            .map((x) => (
              <div key={x.key} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3" data-testid={`last-${x.key}`}>
                <span className="w-40 shrink-0 font-semibold text-brand-900">
                  {x.icon} {t(x.label as MsgKey)}
                </span>
                {LASTS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLast((s) => ({ ...s, [x.key]: l }))}
                    className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ${(last[x.key] ?? "unsure") === l ? "bg-brand-600 text-white ring-brand-600" : "bg-white ring-line"}`}
                  >
                    {t(`mtLast_${l}` as MsgKey)}
                  </button>
                ))}
              </div>
            ))}
          <p className="text-sm text-muted">{t("mtSetupHint")}</p>
        </section>
      )}
      {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-primary"
          disabled={!count || pending}
          data-testid="setup-save"
          onClick={() =>
            start(async () => {
              const r = await setupThings({ propertyId: pid || null, things: things.map((x) => ({ key: x.key, last: last[x.key] ?? "unsure" })), lists: lists.map((x) => x.key) });
              if (r.error) return setMsg(r.error);
              router.push("/maintenance");
              router.refresh();
            })
          }
        >
          {count ? t("mtSetUpN", { n: count }) : t("mtPickSome")}
        </button>
        <button
          type="button"
          className="tap text-sm font-semibold text-muted underline"
          onClick={() =>
            start(async () => {
              await skipSetup();
              router.push("/maintenance");
            })
          }
        >
          {t("mtSkip")}
        </button>
      </div>
    </div>
  );
}
