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

/** The neravu mark (a roofline over three beds on an emerald tile), drawn at x, y with this size. */
function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const k = size / 32;
  const rr = (rx: number, ry: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x + rx * k, y + ry * k, w * k, h * k, r * k);
    ctx.fill();
  };
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, "#0f4a40");
  g.addColorStop(1, "#06201c");
  ctx.fillStyle = g;
  rr(0, 0, 32, 32, 9);
  ctx.strokeStyle = "#ffaa33";
  ctx.lineWidth = 2.6 * k;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x + 7 * k, y + 15.5 * k);
  ctx.lineTo(x + 16 * k, y + 8 * k);
  ctx.lineTo(x + 25 * k, y + 15.5 * k);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  rr(8.5, 18.5, 4, 6, 1.4);
  rr(14, 18.5, 4, 6, 1.4);
  ctx.globalAlpha = 0.55;
  rr(19.5, 18.5, 4, 6, 1.4);
  ctx.globalAlpha = 1;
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
  ctx.textBaseline = "middle";

  // Top: the logo and name on the left, the address on the right.
  drawLogo(ctx, 70, 50, 96);
  ctx.fillStyle = "#0c1f3a";
  ctx.font = `800 56px ${FONT}`;
  ctx.fillText("neravu", 186, 100);
  ctx.textAlign = "right";
  ctx.fillStyle = "#64748b";
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText("neravupg.com", 1010, 100);
  ctx.textAlign = "left";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(70, 175, 940, 3);

  ctx.textBaseline = "top";
  ctx.font = `120px ${FONT}`;
  ctx.fillStyle = "#0c1f3a";
  ctx.fillText(s.emoji, 70, 215);

  // The title gets smaller when it is long, so it never takes more than four lines.
  let size = 64;
  let lines: string[] = [];
  for (const sz of [64, 54, 46, 40]) {
    size = sz;
    ctx.font = `800 ${sz}px ${FONT}`;
    lines = wrap(ctx, s.title, 940);
    if (lines.length <= 4) break;
  }
  let y = 365;
  for (const l of lines) {
    ctx.fillText(l, 70, y);
    y += size * 1.22;
  }

  ctx.fillStyle = "#475569";
  ctx.font = `500 40px ${FONT}`;
  y += 8;
  for (const t of s.lines) {
    for (const l of wrap(ctx, t, 940)) {
      ctx.fillText(l, 70, y);
      y += 52;
    }
  }

  // The figure box sits under the text, not at a fixed spot, so short cards have no big gap.
  const top = Math.min(780, y + 40);
  ctx.fillStyle = "#eef2ff";
  ctx.fillRect(70, top, 940, 200);
  ctx.fillStyle = "#4338ca";
  ctx.font = `900 100px ${FONT}`;
  ctx.fillText(s.big, 100, top + 18);
  ctx.fillStyle = "#334155";
  ctx.font = `600 36px ${FONT}`;
  ctx.fillText(wrap(ctx, s.bigLabel, 880)[0] ?? "", 100, top + 140);

  ctx.fillStyle = "#64748b";
  ctx.font = `500 32px ${FONT}`;
  ctx.fillText(s.footer, 70, 1020);

  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}
