import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentOwner } from "@/lib/auth";
import { ID_PDF_MAX, ID_PHOTO_MAX, canOpenImage, isHeic, isLockedPdf, isPdf, readIdBytes } from "@/lib/id-proof";
import { tooMany, tooManyKey } from "@/lib/throttle";

export const maxDuration = 60;


/**
 * POST { image: base64, mediaType, propertyId? } -> the ID type and number read from the photo or PDF, signed so
 * the form's save step can trust them. With propertyId: the public Join page. Without: the signed-in owner.
 * Sent as plain JSON (not a file upload): it gets through on every phone and network we have seen.
 */
export async function POST(req: Request) {
  let body: { image?: unknown; mediaType?: unknown; propertyId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const propertyId = typeof body.propertyId === "string" ? body.propertyId.slice(0, 40) : null;
  if (propertyId) {
    // Per address, with room for a PG's tenants sharing one Wi-Fi; and a ceiling per PG link (each read costs money).
    if (await tooMany("id-read", 60, 60 * 60 * 1000) || tooManyKey(`id-read-prop:${propertyId}`, 400, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
    if (!(await db.property.findUnique({ where: { id: propertyId }, select: { id: true } }))) return NextResponse.json({ error: "link" }, { status: 404 });
  } else {
    const owner = await currentOwner();
    if (!owner) return NextResponse.json({ error: "login" }, { status: 401 });
    if (await tooMany(`id-read:${owner.id}`, 60, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  const { image, mediaType } = body;
  if (typeof image !== "string" || typeof mediaType !== "string" || !(mediaType.startsWith("image/") || mediaType === "application/pdf" || mediaType === "application/octet-stream") || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    console.error(`ID photo refused: type "${String(mediaType)}", ${typeof image === "string" ? Math.round(image.length / 1365) : 0} KB`);
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  if (image.length > ID_PHOTO_MAX * 1.37) return NextResponse.json({ error: "big" }, { status: 413 });
  const bytes = new Uint8Array(Buffer.from(image, "base64"));
  // A PDF must really be one, small enough, and not locked with a password; a photo must not be a PDF.
  if (isPdf(bytes) !== (mediaType === "application/pdf")) return NextResponse.json({ error: "bad" }, { status: 400 });
  if (isPdf(bytes) && bytes.length > ID_PDF_MAX) return NextResponse.json({ error: "big" }, { status: 413 });
  if (isPdf(bytes) && isLockedPdf(bytes)) return NextResponse.json({ error: "locked" }, { status: 422 });
  // Any image format the server can open (JPEG, PNG, WebP, GIF, TIFF, AVIF...). One it cannot open is refused here.
  if (!isPdf(bytes) && !(await canOpenImage(bytes))) return NextResponse.json({ error: isHeic(bytes) ? "heic" : "bad" }, { status: isHeic(bytes) ? 415 : 400 });
  return NextResponse.json(await readIdBytes(bytes, mediaType));
}
