import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentOwner } from "@/lib/auth";
import { ID_PDF_MAX, ID_PHOTO_MAX, isPdf, readIdBytes } from "@/lib/id-proof";
import { tooMany } from "@/lib/throttle";

export const maxDuration = 60;

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/**
 * POST { image: base64, mediaType, propertyId? } -> the ID type and number read from the photo, signed so
 * the form's save step can trust them. With propertyId: the public Join page. Without: the signed-in owner.
 * Sent as plain JSON (not a file upload): it gets through on every phone and network we have seen.
 */
export async function POST(req: Request) {
  let body: { image?: unknown; mediaType?: unknown; propertyId?: unknown; pdfSha?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const propertyId = typeof body.propertyId === "string" ? body.propertyId.slice(0, 40) : null;
  if (propertyId) {
    if (await tooMany("id-read", 12, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
    if (!(await db.property.findUnique({ where: { id: propertyId }, select: { id: true } }))) return NextResponse.json({ error: "link" }, { status: 404 });
  } else {
    const owner = await currentOwner();
    if (!owner) return NextResponse.json({ error: "login" }, { status: 401 });
    if (await tooMany(`id-read:${owner.id}`, 60, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  }
  const { image, mediaType } = body;
  if (typeof image !== "string" || typeof mediaType !== "string" || !TYPES.includes(mediaType) || !/^[A-Za-z0-9+/=]+$/.test(image)) {
    console.error(`ID photo refused: type "${String(mediaType)}", ${typeof image === "string" ? Math.round(image.length / 1365) : 0} KB`);
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  if (image.length > ID_PHOTO_MAX * 1.37) return NextResponse.json({ error: "big" }, { status: 413 });
  const bytes = new Uint8Array(Buffer.from(image, "base64"));
  // A PDF turned into a picture on the phone: read the picture, sign for the PDF that will be saved (its
  // SHA-256, so the PDF itself does not have to be sent twice).
  if (typeof body.pdfSha === "string" && mediaType !== "application/pdf") {
    if (!/^[0-9a-f]{64}$/.test(body.pdfSha)) return NextResponse.json({ error: "bad" }, { status: 400 });
    return NextResponse.json(await readIdBytes(bytes, mediaType, body.pdfSha));
  }
  if (mediaType === "application/pdf") {
    if (!isPdf(bytes)) return NextResponse.json({ error: "bad" }, { status: 400 });
    if (bytes.length > ID_PDF_MAX) return NextResponse.json({ error: "big" }, { status: 413 });
  }
  return NextResponse.json(await readIdBytes(bytes, mediaType));
}
