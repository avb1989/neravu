"use client";

import { useState, useTransition } from "react";
import { SheetButton, useSheet } from "@/components/sheet";
import { saveDashScope } from "@/app/actions/scope";

export type ScopeText = { all: string; n: string; title: string; apply: string; allBtn: string; note: string };

function ScopeForm({ properties, selected, text }: { properties: { id: string; name: string }[]; selected: string[]; text: ScopeText }) {
  const sheet = useSheet();
  const [picked, setPicked] = useState<string[]>(selected.length ? selected : properties.map((p) => p.id));
  const [pending, start] = useTransition();
  const allOn = picked.length === properties.length;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <div className="space-y-3" data-testid="scope-form">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line bg-canvas px-3 font-semibold text-brand-900">
        <input type="checkbox" className="h-5 w-5" checked={allOn} onChange={() => setPicked(allOn ? [] : properties.map((p) => p.id))} data-testid="scope-all" />
        {text.allBtn}
      </label>
      <ul className="space-y-2">
        {properties.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 text-brand-900">
              <input type="checkbox" className="h-5 w-5" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} data-testid={`scope-${p.id}`} />
              {p.name}
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">{text.note}</p>
      <button
        type="button"
        className="btn-primary w-full justify-center"
        disabled={picked.length === 0 || pending}
        onClick={() =>
          start(async () => {
            await saveDashScope(allOn ? [] : picked);
            sheet?.close();
          })
        }
        data-testid="scope-apply"
      >
        {text.apply}
      </button>
    </div>
  );
}

/** A drop-down at the top of the owner's screens: which properties to look at. One, several or all; the choice is kept for next time. */
export function PropertyScope({ properties, selected, text }: { properties: { id: string; name: string }[]; selected: string[]; text: ScopeText }) {
  if (properties.length < 2) return null;
  const names = properties.filter((p) => selected.includes(p.id));
  const label = selected.length === 0 ? text.all : names.length === 1 ? names[0].name : text.n.replace("{n}", String(names.length));
  return (
    <div className="mb-3" data-testid="scope-bar">
      <SheetButton
        label={
          <span className="flex items-center gap-2">
            <span className="truncate" data-testid="scope-label">{label}</span>
            <span aria-hidden>▾</span>
          </span>
        }
        title={text.title}
        className="btn-secondary max-w-full"
        testid="scope-open"
      >
        <ScopeForm properties={properties} selected={selected} text={text} />
      </SheetButton>
    </div>
  );
}
