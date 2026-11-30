/** The picture that goes to WhatsApp with a tip: drawn in the browser, so every language uses the phone's own fonts. */
export type ShareImage = {
  emoji: string;
  /** The one category the tip belongs to, e.g. "Tenants". */
  category: string;
  /** Two or three short lines. Numbers sit between BOLD_ON and BOLD_OFF and are drawn bold. */
  bullets: string[];
  /** The big figure and what it is. */
  big: string;
  bigLabel: string;
  footer: string;
};
export const BOLD_ON = "\u0001";
export const BOLD_OFF = "\u0002";

const FONT = "system-ui, 'Noto Sans', 'Noto Sans Kannada', 'Noto Sans Telugu', 'Noto Sans Devanagari', sans-serif";

type Word = { w: string; bold: boolean; glue: boolean };
/** Split text into words, remembering which are inside the bold markers. */
function words(text: string): Word[] {
  const out: Word[] = [];
  let bold = false;
  let cur = "";
  let glue = false; // the word touches the one before it, with no space between (like a full stop after a number)
  let prevSpace = true;
  const push = () => {
    if (cur) out.push({ w: cur, bold, glue });
    cur = "";
  };
  for (const ch of text) {
    if (ch === BOLD_ON || ch === BOLD_OFF) {
      push();
      bold = ch === BOLD_ON;
    } else if (ch === " ") {
      push();
      prevSpace = true;
    } else {
      if (!cur) glue = !prevSpace;
      cur += ch;
      prevSpace = false;
    }
  }
  push();
  return out;
}
const font = (size: number, bold: boolean) => `${bold ? 900 : 500} ${size}px ${FONT}`;
/** Lay words out in lines no wider than maxW. A number that touches a word (₹3,750.) stays one word. */
function layout(ctx: CanvasRenderingContext2D, text: string, size: number, maxW: number): Word[][] {
  const lines: Word[][] = [[]];
  let x = 0;
  ctx.font = font(size, false);
  const space = ctx.measureText(" ").width;
  for (const w of words(text)) {
    ctx.font = font(size, w.bold);
    const wd = ctx.measureText(w.w).width;
    const gap = x > 0 && !w.glue ? space : 0;
    if (x > 0 && !w.glue && x + gap + wd > maxW) {
      lines.push([]);
      x = 0;
      w.glue = false;
    }
    lines[lines.length - 1].push(w);
    x += (x > 0 ? gap : 0) + wd;
  }
  return lines;
}
function drawLine(ctx: CanvasRenderingContext2D, line: Word[], x: number, y: number, size: number, color: string, boldColor: string) {
  ctx.font = font(size, false);
  const space = ctx.measureText(" ").width;
  line.forEach((w, i) => {
    if (i > 0 && !w.glue) x += space;
    ctx.font = font(size, w.bold);
    ctx.fillStyle = w.bold ? boldColor : color;
    ctx.fillText(w.w, x, y);
    x += ctx.measureText(w.w).width;
  });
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
  ctx.fillStyle = "#5a6a66";
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText("neravupg.com", 1010, 100);
  ctx.textAlign = "left";
  ctx.fillStyle = "#dbe7e3";
  ctx.fillRect(70, 175, 940, 3);

  // The icon, and the one category it belongs to beside it.
  ctx.textBaseline = "top";
  ctx.font = `110px ${FONT}`;
  ctx.fillStyle = "#0c1f3a";
  ctx.fillText(s.emoji, 70, 222);
  ctx.font = `800 46px ${FONT}`;
  const catW = Math.min(780, ctx.measureText(s.category).width + 64);
  ctx.fillStyle = "#fbf0dc";
  ctx.beginPath();
  ctx.roundRect(200, 239, catW, 80, 40);
  ctx.fill();
  ctx.fillStyle = "#8f5200";
  ctx.textBaseline = "middle";
  ctx.fillText(s.category, 232, 280, 716);
  ctx.textBaseline = "top";

  // The bullets: simple words, the numbers in bold. The text gets smaller when there is a lot of it.
  let size = 52;
  let laid: Word[][][] = [];
  for (const sz of [52, 46, 40]) {
    size = sz;
    laid = s.bullets.map((b) => layout(ctx, b, sz, 890));
    if (laid.reduce((n, l) => n + l.length, 0) <= 6) break;
  }
  let y = 362;
  const gap = size * 0.55;
  for (const b of laid) {
    ctx.fillStyle = "#8f5200";
    ctx.beginPath();
    ctx.arc(86, y + size * 0.55, 9, 0, Math.PI * 2);
    ctx.fill();
    for (const line of b) {
      drawLine(ctx, line, 120, y, size, "#2a3b37", "#0c1f3a");
      y += size * 1.3;
    }
    y += gap;
  }

  // The figure box sits under the bullets, not at a fixed spot, so short cards have no big gap.
  const top = Math.min(790, y + 20);
  ctx.fillStyle = "#fbf0dc";
  ctx.fillRect(70, top, 940, 190);
  ctx.fillStyle = "#8f5200";
  ctx.font = `900 92px ${FONT}`;
  ctx.fillText(s.big, 100, top + 14);
  ctx.fillStyle = "#2a3b37";
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText(s.bigLabel, 100, top + 132, 880);

  ctx.fillStyle = "#5a6a66";
  ctx.font = `500 30px ${FONT}`;
  ctx.fillText(s.footer, 70, 1022, 940);

  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}
