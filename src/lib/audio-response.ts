/**
 * Serve a stored voice note so every phone can play it.
 * iPhone Safari (and WhatsApp's in-app browser on iPhone) only plays audio when the server answers "Range" requests
 * (the browser asks for the first bytes, then the rest) with 206 Partial Content. Without that it shows an error and
 * stays silent, so a plain 200 with the whole file is not enough.
 */
export function audioResponse(req: Request, data: Uint8Array | Buffer, mime: string): Response {
  const bytes = new Uint8Array(data);
  const size = bytes.length;
  const base = {
    "Content-Type": mime.split(";")[0].trim(),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (!m || (m[1] === "" && m[2] === "")) return new Response(bytes, { headers: { ...base, "Content-Length": String(size) } });
  let start: number;
  let end: number;
  if (m[1] === "") {
    // "the last N bytes"
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}
