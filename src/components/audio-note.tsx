"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { AppIcon } from "@/components/icons";

export function AudioNote({ name = "audio" }: { name?: string }) {
  const T = useT();
  const input = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { stream.current?.getTracks().forEach(t => t.stop()); if (timer.current) clearInterval(timer.current); }, []);
  const stop = () => { if (recorder.current?.state === "recording") recorder.current.stop(); };
  const start = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setError("Audio recording is not supported on this device. Choose an audio file instead."); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const mime = ["audio/mp4","audio/webm;codecs=opus","audio/webm"].find(x => MediaRecorder.isTypeSupported(x));
      const r = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      recorder.current = r; chunks.current = [];
      r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        const blob = new Blob(chunks.current, { type: r.mimeType || "audio/webm" });
        if (blob.size > 6 * 1024 * 1024) setError("Audio note must be under 6 MB. Please record a shorter note.");
        else if (input.current) {
          const ext = blob.type.includes("mp4") ? "m4a" : "webm";
          const dt = new DataTransfer(); dt.items.add(new File([blob], "maintenance-note." + ext, { type: blob.type.split(";")[0] })); input.current.files = dt.files;
        }
        s.getTracks().forEach(t => t.stop()); stream.current = null; setRecording(false);
        if (timer.current) clearInterval(timer.current);
      };
      r.start(); setRecording(true); setSeconds(0);
      timer.current = setInterval(() => setSeconds(v => { if (v >= 119) stop(); return v + 1; }), 1000);
    } catch { setError("Microphone permission was not granted."); }
  };
  return <div className="space-y-2">
    <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm font-medium text-brand-900" data-testid="audio-tip">{T("mtAudioTip")}</p>
    <input ref={input} name={name} type="file" accept="audio/*" className="input" aria-label={T("mtAttachAudio")} />
    <div className="flex items-center gap-2">
      {!recording ? <button type="button" className="btn-secondary btn-sm" onClick={start}><AppIcon name="mic" className="h-4 w-4" /> {T("mtRecordVoice")}</button> : <button type="button" className="btn-danger btn-sm" onClick={stop}>{T("mtStopRecording")} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")}</button>}
      <span className="text-xs text-muted">{T("mtAudioLimit")}</span>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
