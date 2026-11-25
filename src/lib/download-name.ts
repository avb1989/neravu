const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif" };

/** When the link asks for a download (?download=1), the headers that save the photo with a proper name instead of showing it. */
export function downloadHeaders(req: Request, mime: string, base: string): Record<string, string> {
  if (new URL(req.url).searchParams.get("download") !== "1") return {};
  return { "Content-Disposition": `attachment; filename="${base}.${EXT[mime] ?? "jpg"}"` };
}
