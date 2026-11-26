import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { tooMany } from "@/lib/throttle";

/** A phone stops alerts. The endpoint is a long secret address only that phone knows. */
export async function POST(req: Request) {
  if (await tooMany("push-unsubscribe", 30, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { endpoint?: unknown };
  if (typeof body.endpoint !== "string" || !body.endpoint) return NextResponse.json({ error: "bad" }, { status: 400 });
  await db.pushSubscription.deleteMany({ where: { endpoint: body.endpoint } });
  return NextResponse.json({ ok: true });
}
