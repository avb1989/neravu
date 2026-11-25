/** The picture that goes to WhatsApp with a tip: drawn in the browser, so every language uses the phone's own fonts. */
export type ShareImage = {
  emoji: string;
  /** The first line, e.g. "Onion: ₹76 a kg paid". */
  title: string;
  /** Small lines under it. */
  lines: string[];
  /** The big figure and what it is. */
  big: string;
  bigLabel: string;
  footer: string;
};

const FONT = "system-ui, 'Noto Sans', 'Noto Sans Kannada', 'Noto Sans Telugu', 'Noto Sans Devanagari', sans-serif";

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let line = "";
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(t).width > maxW) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** A square card, 1080 by 1080, as a PNG. */
export function makeShareImage(s: ShareImage): Promise<Blob | null> {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1080;
  const ctx = c.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = "#0c1f3a";
  ctx.fillRect(0, 0, 1080, 40);
  ctx.textBaseline = "top";

  ctx.font = `140px ${FONT}`;
  ctx.fillText(s.emoji, 70, 90);

  ctx.fillStyle = "#0c1f3a";
  ctx.font = `800 64px ${FONT}`;
  let y = 270;
  for (const l of wrap(ctx, s.title, 940)) {
    ctx.fillText(l, 70, y);
    y += 78;
  }

  ctx.fillStyle = "#475569";
  ctx.font = `500 42px ${FONT}`;
  y += 10;
  for (const t of s.lines) {
    for (const l of wrap(ctx, t, 940)) {
      ctx.fillText(l, 70, y);
      y += 56;
    }
  }

  // The figure box sits under the text, not at a fixed spot, so short cards have no big gap.
  const top = Math.min(700, y + 70);
  ctx.fillStyle = "#eef2ff";
  ctx.fillRect(70, top, 940, 230);
  ctx.fillStyle = "#4338ca";
  ctx.font = `900 110px ${FONT}`;
  ctx.fillText(s.big, 100, top + 25);
  ctx.fillStyle = "#334155";
  ctx.font = `600 40px ${FONT}`;
  ctx.fillText(s.bigLabel, 100, top + 160);

  ctx.fillStyle = "#64748b";
  ctx.font = `500 34px ${FONT}`;
  ctx.fillText(s.footer, 70, 985);
  ctx.fillStyle = "#0c1f3a";
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText("neravupg.com", 70, 1030);

  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}
