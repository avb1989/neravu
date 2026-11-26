"use client";

import { useMemo, useState, useTransition } from "react";
import { useI18n } from "@/lib/i18n/client";
import { ANNOUNCEMENTS, announcementTextWith, type Announcement } from "@/lib/announce";
import { asLang } from "@/lib/i18n/core";
import type { MsgKey } from "@/lib/i18n/messages";
import { CopyButton } from "@/components/copy-button";
import { Glyph } from "@/components/icons";
import { sendBulkAnnouncement } from "@/app/actions/whatsapp-messages";
import { WhatsAppIcon } from "@/components/icons";

type T = { id: string; name: string; phone: string; language: string | null; propertyId: string };

const ICON: Record<Announcement, string> = { WATER: "droplet", POWER: "bolt", PEST: "bug", TANK: "bucket", NOTICE: "pin", OWN: "pencil" };

/** Compose once and send directly through Neravu's WhatsApp Cloud API to every selected tenant. */
export function AnnounceComposer({
  properties,
  tenants,
  pgName,
  connected,
  whatsapp,
}: {
  properties: { id: string; name: string }[];
  tenants: T[];
  pgName: string;
  connected: boolean;
  /** WhatsApp itself is working (when false, the message still goes as an alert on phones and in My PG). */
  whatsapp: boolean;
}) {
  const { t, lang } = useI18n();
  const [kind, setKind] = useState<Announcement>("WATER");
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [prop, setProp] = useState("ALL");
  const [result, setResult] = useState<{ ok?: string; error?: string; sent?: number; failed?: number } | null>(null);
  const [pending, startTransition] = useTransition();
  const pgOf = (id: string) => (properties.length > 1 ? properties.find((p) => p.id === id)?.name ?? pgName : pgName);
  const groupPg = prop === "ALL" ? pgName : pgOf(prop);
  const text = useMemo(() => announcementTextWith(t, kind, { pg: groupPg, when, note }), [kind, t, groupPg, when, note]);
  const people = tenants.filter((x) => prop === "ALL" || x.propertyId === prop);
  const needsWhen = kind !== "NOTICE" && kind !== "OWN";
  const needsNote = kind === "NOTICE" || kind === "OWN";
  const chip = (on: boolean) => `rounded-xl px-3 py-2 text-sm font-semibold ${on ? "bg-brand-600 text-white" : "bg-white text-ink ring-1 ring-line"}`;
  const canSend = connected && people.length > 0 && people.length <= 200 && (!needsWhen || !!when.trim()) && (!needsNote || !!note.trim()) && !pending;

  function send() {
    if (!canSend) return;
    const confirmed = window.confirm(t("annConfirm", { n: String(people.length), where: prop === "ALL" ? t("annAllWhere") : pgOf(prop) }));
    if (!confirmed) return;
    setResult(null);
    startTransition(async () => {
      const r = await sendBulkAnnouncement({ kind, propertyId: prop, when, note });
      setResult(r);
    });
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="label">{t("annMsgType")}</p>
            <p className="text-xs text-muted">{t("annMsgTypeHint")}</p>
          </div>
          <span className={connected ? "rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700" : "rounded-full bg-marigold-100 px-3 py-1 text-xs font-semibold text-marigold-700"}>
            {connected ? (whatsapp ? t("annConnected") : t("annAlertsOnly")) : t("annNotConnected")}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ANNOUNCEMENTS.map((k) => (
            <button key={k} type="button" className={chip(kind === k)} onClick={() => { setKind(k); setResult(null); }} aria-pressed={kind === k}>
              <span className="inline-flex items-center gap-1.5"><Glyph g={ICON[k]} className="h-4 w-4" /> {t(`annK_${k}` as MsgKey)}</span>
            </button>
          ))}
        </div>
        {properties.length > 1 && (
          <label className="block">
            <span className="label">{t("annSendTo")}</span>
            <select className="input sm:max-w-sm" value={prop} onChange={(e) => { setProp(e.target.value); setResult(null); }}>
              <option value="ALL">{t("annAllProps")}</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        {needsWhen && (
          <label className="block">
            <span className="label">{t("annWhen")}</span>
            <input className="input sm:max-w-md" value={when} onChange={(e) => setWhen(e.target.value)} placeholder={t("annWhenPh")} maxLength={80} />
          </label>
        )}
        <label className="block">
          <span className="label">{needsNote ? t("annMessage") : t("annNote")}</span>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={needsNote ? t("annWritePh") : t("annExtraPh")} />
        </label>
      </div>

      <div className="card p-4 sm:p-5">
        <p className="label">{t("annPreview")}</p>
        <pre className="rounded-xl bg-canvas p-3 font-sans text-sm whitespace-pre-wrap" data-testid="ann-text">{text}</pre>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted">
            <strong className="text-brand-900">{t("annSelected", { n: String(people.length) })}</strong>
            {people.length > 200 ? " · " + t("annMax200") : ""}
          </div>
          <CopyButton text={text} />
        </div>
        <button type="button" className="btn-wa mt-4 w-full sm:w-auto" disabled={!canSend} onClick={send}>
          {whatsapp ? <WhatsAppIcon className="h-4 w-4" /> : null} {pending ? t("annSending") : whatsapp ? t("annSendBtn", { n: String(people.length) }) : t("annSendAlertBtn", { n: String(people.length) })}
        </button>
        {result?.ok && <p role="status" className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{result.ok}</p>}
        {result?.error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{result.error}</p>}
        <p className="mt-3 text-xs text-muted">
          {t("annFootnote")}
        </p>
      </div>

      <div className="card p-4 sm:p-5">
        <p className="label">{t("annRecipients")}</p>
        <ul className="divide-y divide-line">
          {people.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
              <span className="shrink-0 text-xs text-muted">{p.phone} · {asLang(p.language ?? lang).toUpperCase()}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
