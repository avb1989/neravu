// A small copy of a stored photo for list rows: a 56-pixel thumbnail should not download a 150 KB picture.
// Ask with ?w=240 on the photo's own address; without it the full picture is returned as before.
const SIZES = new Set([120, 160, 240]);

export async function maybeThumb(req: Request, data: Uint8Array, mime: string): Promise<{ data: Uint8Array<ArrayBuffer>; mime: string }> {
  const w = Number(new URL(req.url).searchParams.get("w"));
  const whole = { data: new Uint8Array(data) as Uint8Array<ArrayBuffer>, mime };
  if (!SIZES.has(w) || !mime.startsWith("image/")) return whole;
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(Buffer.from(data)).rotate().resize({ width: w, height: w, fit: "cover" }).jpeg({ quality: 60 }).toBuffer();
    return { data: Uint8Array.from(out), mime: "image/jpeg" };
  } catch {
    return whole;
  }
}
