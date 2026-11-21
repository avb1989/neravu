import { isLang } from "@/lib/i18n/core";
import { dictFor } from "@/lib/i18n/dict";

// One language's texts for the browser. The address carries a version (?v=), so it can be cached for a year.
// Sent as plain JSON: the host compresses it on the way (about a third of the size).
const bodies = new Map<string, string>();

export async function GET(req: Request, ctx: { params: Promise<{ lang: string }> }) {
  const { lang } = await ctx.params;
  if (!isLang(lang)) return new Response("Not found", { status: 404 });
  let body = bodies.get(lang);
  if (!body) {
    body = JSON.stringify(dictFor(lang));
    bodies.set(lang, body);
  }
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": versioned ? "public, max-age=31536000, s-maxage=31536000, immutable" : "public, max-age=300, s-maxage=300",
    },
  });
}
