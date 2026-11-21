import "server-only";

/** Is the cheap text reader switched on? It is when GOOGLE_VISION_KEY is set (in Vercel for the live app). */
export const googleOcrEnabled = () => !!process.env.GOOGLE_VISION_KEY;

/**
 * The text Google Cloud Vision finds in a picture, or null if it is off, slow or fails for any reason.
 * Never throws: the caller then reads the picture with the vision model instead.
 */
export async function googleOcrText(base64: string): Promise<string | null> {
  const key = process.env.GOOGLE_VISION_KEY;
  if (!key) return null;
  const base = process.env.GOOGLE_VISION_BASE ?? "https://vision.googleapis.com";
  try {
    const res = await fetch(`${base}/v1/images:annotate`, {
      method: "POST",
      signal: AbortSignal.timeout(8_000),
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ requests: [{ image: { content: base64 }, features: [{ type: "DOCUMENT_TEXT_DETECTION" }] }] }),
    });
    if (!res.ok) {
      console.error(`Google OCR: ${res.status}`);
      return null;
    }
    const json = (await res.json()) as { responses?: { fullTextAnnotation?: { text?: string }; error?: unknown }[] };
    const r = json.responses?.[0];
    if (!r || r.error) return null;
    return r.fullTextAnnotation?.text ?? null;
  } catch (e) {
    console.error("Google OCR failed:", (e as Error).message);
    return null;
  }
}
