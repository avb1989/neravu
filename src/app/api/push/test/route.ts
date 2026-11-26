import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { asLang, makeT } from "@/lib/i18n";
import { pushConfigured, pushTo } from "@/lib/notify";
import { tooMany } from "@/lib/throttle";

/** "Send a test": one alert to the phone that asks, so the person can see that it works. */
export async function POST(req: Request) {
  if (await tooMany("push-test", 8, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  if (!(await pushConfigured())) return NextResponse.json({ error: "off" }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { endpoint?: unknown; lang?: unknown };
  if (typeof body.endpoint !== "string") return NextResponse.json({ error: "bad" }, { status: 400 });
  const sub = await db.pushSubscription.findUnique({ where: { endpoint: body.endpoint }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
  if (!sub) return NextResponse.json({ error: "none" }, { status: 404 });
  const t = makeT(asLang(typeof body.lang === "string" ? body.lang : "en"));
  const r = await pushTo([sub], { title: "Neravu", body: t("ntTestBody"), tag: "test" });
  return NextResponse.json({ ok: r.ok > 0 });
}
