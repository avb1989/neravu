import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import QRCode from "qrcode";
import sharp from "sharp";
import { ImageResponse } from "next/og";
import { jpegsToPdf } from "./pdf";

/**
 * The 4 x 6 inch posters for the reception: one for people moving in, one for people who already live here, and one for people who are just asking about a bed. English only. The QR code is the
 * property's own join link (`/join/<id>`, `?stay=1` for people who already stay, and `/enquire/<id>` for an enquiry), so each property gets its own pair.
 * Drawn at 1200 x 1800 pixels (300 dots per inch), in the same look as the printed posters.
 */
export type PosterKind = "new" | "stay" | "enquiry";
export const isPosterKind = (k: string): k is PosterKind => k === "new" || k === "stay" || k === "enquiry";

const W = 1200;
const H = 1800;
const C = { green: "#0f4a40", gold: "#ffd166", amber: "#ffaa33", ink: "#0c1f3a", soft: "#cfe6e0", dark: "#06201c" };

const TEXT: Record<PosterKind, { tag: string; line1: string; line2: string; sub: string; steps: [string, string][] }> = {
  new: {
    tag: "NEW TENANT",
    line1: "Moving in?",
    line2: "Scan and join.",
    sub: "Fill your details in 2 minutes. No app to install.",
    steps: [["Scan the code", "Use your phone camera"], ["Fill your details", "Take a photo of your ID"], ["Your manager confirms your bed", "You get a message on WhatsApp"]],
  },
  enquiry: {
    tag: "LOOKING FOR A BED?",
    line1: "Want to stay here?",
    line2: "Scan and ask us.",
    sub: "See which beds are free and the rent. Leave your number and we call you back.",
    steps: [["Scan the code", "Use your phone camera"], ["See free beds and rent", "Always up to date"], ["Leave your number", "We call you back"]],
  },
  stay: {
    tag: "ALREADY STAYING HERE",
    line1: "Live here already?",
    line2: "Scan and register.",
    sub: "Fill this form once, about 2 minutes. Get your own page for rent, receipts and problems.",
    steps: [["Scan the code", "Keep your Aadhaar, PAN or passport ready"], ["Tap your room and bed", "Add your rent and deposit"], ["Your manager checks and confirms", "Then your page is ready"]],
  },
};

let fonts: Promise<{ bold: Buffer; black: Buffer }> | null = null;
const loadFonts = () => (fonts ??= Promise.all([readFile(join(process.cwd(), "src/assets/fonts/Inter-Bold.otf")), readFile(join(process.cwd(), "src/assets/fonts/Inter-ExtraBold.otf"))]).then(([bold, black]) => ({ bold, black })));

/** The PG's name next to "neravu", sized so a long name still fits on one or two lines. */
const nameSize = (name: string) => (name.length <= 14 ? 60 : name.length <= 20 ? 50 : name.length <= 28 ? 42 : 36);

/** The poster as a PNG, 1200 x 1800. `link` is where the QR code goes; `pgName` is shown after "neravu" as "neravu × PG name", like a partnership. */
export async function renderPosterPng(kind: PosterKind, link: string, pgName: string, phone: string | null = null): Promise<Buffer> {
  const pg = pgName.trim().slice(0, 60);
  const call = (phone ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, 20);
  // The line at the foot: how to reach the PG on the enquiry poster (when it has a number), else a note about privacy.
  const foot = kind === "enquiry" && call ? [{ text: "Questions? Call us", big: false }, { text: call, big: true }] : [{ text: "Your details are private.", big: false }, { text: "Only this PG's manager sees them.", big: false }];
  const t = TEXT[kind];
  const [{ bold, black }, qr] = await Promise.all([loadFonts(), QRCode.toDataURL(link, { margin: 0, scale: 20, errorCorrectionLevel: "M", color: { dark: C.ink, light: "#ffffff" } })]);
  const img = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.green, color: "#fff", fontFamily: "Inter" }}>
        <div style={{ display: "flex", flexDirection: "column", padding: "46px 62px 0" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <svg width="88" height="88" viewBox="0 0 32 32" style={{ flexShrink: 0 }}>
              <rect width="32" height="32" rx="9" fill="#ffffff" />
              <path d="M7 15.5 16 8l9 7.5" fill="none" stroke={C.amber} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              <rect x="8.5" y="18.5" width="4" height="6" rx="1.4" fill={C.green} />
              <rect x="14" y="18.5" width="4" height="6" rx="1.4" fill={C.green} />
              <rect x="19.5" y="18.5" width="4" height="6" rx="1.4" fill={C.green} opacity="0.55" />
            </svg>
            <div style={{ display: "flex", marginLeft: 24, fontSize: 60, fontWeight: 800, flexShrink: 0 }}>neravu</div>
            {pg && (
              <div style={{ display: "flex", alignItems: "center", marginLeft: 22, maxWidth: 700 }}>
                <div style={{ display: "flex", fontSize: 50, fontWeight: 800, color: C.gold, flexShrink: 0 }}>×</div>
                <div style={{ display: "flex", marginLeft: 22, fontSize: nameSize(pg), fontWeight: 800, lineHeight: 1.1, maxWidth: 620 }}>{pg}</div>
              </div>
            )}
          </div>
          <div style={{ display: "flex", marginTop: 26 }}>
            <div style={{ display: "flex", fontSize: 31, fontWeight: 800, letterSpacing: 3.5, padding: "13px 29px", borderRadius: 999, background: kind === "new" ? C.gold : kind === "enquiry" ? C.amber : "#ffffff", color: kind === "stay" ? C.green : C.ink }}>{t.tag}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", padding: "30px 62px 0", fontSize: 94, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2 }}>
          <div style={{ display: "flex" }}>{t.line1}</div>
          <div style={{ display: "flex", color: C.gold }}>{t.line2}</div>
        </div>
        <div style={{ display: "flex", padding: "22px 62px 0", fontSize: 39, lineHeight: 1.35, fontWeight: 700, color: C.soft }}>{t.sub}</div>
        <div style={{ display: "flex", justifyContent: "center", marginTop: 32 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 572, background: "#ffffff", borderRadius: 50, padding: "28px 28px 22px", boxShadow: `0 16px 0 ${C.amber}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} width={510} height={510} alt="" />
            <div style={{ display: "flex", marginTop: 19, fontSize: 33, fontWeight: 800, letterSpacing: 2, color: C.ink }}>SCAN WITH YOUR PHONE</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", padding: "50px 62px 0" }}>
          {t.steps.map(([a, b], i) => (
            <div key={a} style={{ display: "flex", marginBottom: 19 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 62, height: 62, borderRadius: 999, background: C.gold, color: C.ink, fontSize: 36, fontWeight: 800, marginRight: 31 }}>{i + 1}</div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 39, fontWeight: 700, lineHeight: 1.25 }}>{a}</div>
                <div style={{ display: "flex", fontSize: 33, fontWeight: 700, color: C.soft }}>{b}</div>
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", marginTop: "auto", alignItems: "center", justifyContent: "space-between", background: C.amber, color: C.dark, padding: "28px 62px 34px" }}>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 33, fontWeight: 800, lineHeight: 1.25 }}>
            {foot.map((l, i) => (
              <div key={i} style={{ display: "flex", fontSize: l.big ? 40 : 33 }}>{l.text}</div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 38, fontWeight: 800 }}>neravupg.com</div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: [{ name: "Inter", data: bold, weight: 700, style: "normal" }, { name: "Inter", data: black, weight: 800, style: "normal" }] },
  );
  return Buffer.from(await img.arrayBuffer());
}

/** The poster as a PDF whose page is exactly 4 x 6 inches (288 x 432 points). */
export async function renderPosterPdf(kind: PosterKind, link: string, pgName: string, phone: string | null = null): Promise<Buffer> {
  const png = await renderPosterPng(kind, link, pgName, phone);
  const jpeg = await sharp(png).flatten({ background: C.green }).jpeg({ quality: 93 }).toBuffer();
  return jpegsToPdf([{ jpeg, width: W, height: H }], kind === "new" ? "Reception poster: new tenant" : kind === "enquiry" ? "Reception poster: enquiry" : "Reception poster: existing tenant", { w: 288, h: 432 });
}
