"use client";

import { useState } from "react";

/** A voice note player. If the phone cannot play the format, a link opens the file instead of showing a dead player. */
export function VoicePlayer({ src, cantPlay, className = "max-w-full", testid }: { src: string; cantPlay: string; className?: string; testid?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="space-y-1">
      <audio src={src} controls preload="none" className={className} data-testid={testid} onError={() => setFailed(true)} />
      {failed && (
        <a href={src} target="_blank" rel="noreferrer" className="block text-sm font-semibold text-brand-600 underline" data-testid="voice-open">
          {cantPlay}
        </a>
      )}
    </div>
  );
}
