import { NextResponse } from "next/server";
import { currentActor } from "@/lib/auth";
import { ScanError, scanEnabled } from "@/lib/receipt-ai";
import { readCare } from "@/lib/care-ai";
import { careContext } from "@/lib/wa-care";
import { guessCare } from "@/lib/care-rules";
import { tooMany } from "@/lib/throttle";

export const maxDuration = 60;

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BASE64 = 3_500_000;

/**
 * POST { image: base64, mediaType, text? } -> { scanned, guess?, read? }. The same reading as a WhatsApp
 * photo: what it most likely is (service, housekeeping, expense, problem, equipment date). Nothing is saved.
 */
export async function POST(req: Request) {
  const actor = await currentActor();
  if (!actor) return NextResponse.json({ error: "login" }, { status: 401 });
  if (await tooMany(`carescan:${actor.owner.id}`, 40, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  let body: { image?: unknown; mediaType?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const { image, mediaType } = body;
  const text = typeof body.text === "string" ? body.text.slice(0, 500) : null;
  if (typeof image !== "string" || typeof mediaType !== "string" || !TYPES.includes(mediaType) || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  if (image.length > MAX_BASE64) return NextResponse.json({ error: "big" }, { status: 413 });
  if (!scanEnabled()) return NextResponse.json({ scanned: false });
  try {
    const { read, receipt } = await readCare({ image: { base64: image, mime: mediaType }, text, ctx: await careContext(actor.owner.id) });
    return NextResponse.json({ scanned: true, guess: guessCare(read), read, category: receipt.category });
  } catch (e) {
    const code = e instanceof ScanError ? e.code : "failed";
    return NextResponse.json({ error: code }, { status: code === "unavailable" ? 503 : 502 });
  }
}
