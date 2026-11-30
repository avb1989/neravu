"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { SheetButton } from "@/components/sheet";
import { PushPrompt } from "@/components/push-prompt";
import { useI18n } from "@/lib/i18n/client";
import type { MsgKey } from "@/lib/i18n";
import type { Note } from "@/lib/notifications";

/** Languages the ▶ button speaks. */
const SPOKEN = ["en", "hi"];
const SPEECH_LANG: Record<string, string> = { en: "en-IN", kn: "kn-IN", te: "te-IN", hi: "hi-IN" };

/** A voice for this language, if the phone or computer has one. */
function voiceFor(lang: string): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const want = (SPEECH_LANG[lang] ?? "en-IN").toLowerCase();
  const prefix = want.slice(0, 2);
  const all = speechSynthesis.getVoices();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  return all.find((v) => norm(v) === want) ?? all.find((v) => norm(v).startsWith(prefix)) ?? null;
}

/**
 * The bell: what needs action, with a ▶ beside each that reads out what to do. The words are looked up when ▶ is pressed,
 * in the language the portal is in at that moment, and spoken with a voice of that language.
 */
function TrayBody({ notes }: { notes: Note[] }) {
  const { t, lang } = useI18n();
  const [playing, setPlaying] = useState<string | null>(null);
  const [noVoice, setNoVoice] = useState(false);
  const live = useRef<string | null>(null);

  // Voices load a moment after the page does on some browsers.
  useEffect(() => {
    if (typeof speechSynthesis === "undefined") return;
    const load = () => void speechSynthesis.getVoices();
    load();
    speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => speechSynthesis.removeEventListener?.("voiceschanged", load);
  }, []);
  useEffect(
    () => () => {
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    },
    [],
  );
  // Changing the language stops what is being said: the next ▶ speaks in the new one.
  useEffect(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    setPlaying(null);
    setNoVoice(false);
  }, [lang]);

  const stop = useCallback(() => {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    live.current = null;
    setPlaying(null);
  }, []);

  const play = (n: Note) => {
    if (playing === n.id) return stop();
    if (typeof speechSynthesis === "undefined") return setNoVoice(true);
    speechSynthesis.cancel();
    const voice = voiceFor(lang);
    if (!voice && lang !== "en") {
      setNoVoice(true);
      return;
    }
    setNoVoice(false);
    const u = new SpeechSynthesisUtterance(t(`ntSay_${n.kind}` as MsgKey, n.params));
    u.lang = SPEECH_LANG[lang] ?? "en-IN";
    if (voice) u.voice = voice;
    u.rate = 0.95;
    u.onend = u.onerror = () => {
      if (live.current === n.id) {
        live.current = null;
        setPlaying(null);
      }
    };
    live.current = n.id;
    setPlaying(n.id);
    speechSynthesis.speak(u);
  };

  // Spoken instructions are offered in English and Hindi only for now; in Kannada and Telugu the written instruction is shown.
  const canPlay = SPOKEN.includes(lang);

  return (
    <div data-testid="tray">
      {notes.length === 0 ? (
        <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700">{t("ntNone")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {notes.map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-3" data-testid="note" data-kind={n.kind}>
              {canPlay && (
              <button
                type="button"
                onClick={() => play(n)}
                className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg ${playing === n.id ? "bg-marigold-400 text-brand-900" : "bg-brand-50 text-brand-700"}`}
                aria-label={playing === n.id ? t("ntStop") : t("ntPlay")}
                data-testid="note-play"
              >
                {playing === n.id ? "■" : "▶"}
              </button>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-brand-900">{t(`ntTitle_${n.kind}` as MsgKey, n.params)}</p>
                <p className="mt-0.5 text-xs text-muted" data-testid="note-say">{t(`ntSay_${n.kind}` as MsgKey, n.params)}</p>
                <Link href={n.href} className="mt-1 inline-block text-sm font-semibold text-brand-600 underline">
                  {t("ntOpen")}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {noVoice && <p className="mt-3 rounded-lg bg-marigold-100 px-3 py-2 text-xs text-marigold-800" data-testid="no-voice">{t("ntNoVoice")}</p>}
    </div>
  );
}

/** The bell in the header. Opening it shows the list; closing it stops any voice. */
export function NotificationTray({ notes, pushKey, onDark = false }: { notes: Note[]; pushKey?: string; /** Drawn on the dark green bar (phone top bar): white bell. */ onDark?: boolean }) {
  const { t } = useI18n();
  const label = (
    <span className="relative inline-flex items-center" data-testid="bell">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6" />
        <path d="M10 19a2 2 0 0 0 4 0" />
      </svg>
      {notes.length > 0 && (
        <span className="absolute -top-1.5 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-marigold-400 px-1 text-xs font-bold text-brand-900" data-testid="bell-count">
          {notes.length > 9 ? "9+" : notes.length}
        </span>
      )}
      <span className="sr-only">{t("ntTitle")}</span>
    </span>
  );

  return (
    <SheetButton label={label} title={t("ntTitle")} className={`rounded-full p-2 ${onDark ? "text-white hover:bg-white/10" : "text-brand-700 hover:bg-brand-50"}`} testid="bell-button">
      <TrayBody notes={notes} />
      <div className="mt-4 border-t border-line pt-4">
        <PushPrompt publicKey={pushKey ?? ""} audience="team" />
      </div>
    </SheetButton>
  );
}
