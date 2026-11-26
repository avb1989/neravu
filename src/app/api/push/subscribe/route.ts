import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentActor } from "@/lib/auth";
import { tooMany } from "@/lib/throttle";

/**
 * A phone agrees to alerts. A tenant's phone says which tenant by the secret in their My PG link (no sign-in there); a team member's phone is
 * known by the sign-in. The same phone sending again just refreshes its row.
 */
export async function POST(req: Request) {
  if (await tooMany("push-subscribe", 30, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  let body: { subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }; token?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const sub = body.subscription;
  const endpoint = typeof sub?.endpoint === "string" ? sub.endpoint : "";
  const p256dh = typeof sub?.keys?.p256dh === "string" ? sub.keys.p256dh : "";
  const auth = typeof sub?.keys?.auth === "string" ? sub.keys.auth : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 600 || !p256dh || !auth) return NextResponse.json({ error: "bad" }, { status: 400 });
  const userAgent = (req.headers.get("user-agent") ?? "").slice(0, 200) || null;

  let owner: { ownerId: string; audience: "TENANT" | "TEAM"; tenantId: string | null; staffId: string | null } | null = null;
  if (typeof body.token === "string") {
    if (!/^[a-f0-9]{32}$/.test(body.token)) return NextResponse.json({ error: "link" }, { status: 404 });
    const t = await db.tenant.findUnique({ where: { payToken: body.token }, select: { id: true, ownerId: true, status: true } });
    if (!t || t.status === "MOVED_OUT") return NextResponse.json({ error: "link" }, { status: 404 });
    owner = { ownerId: t.ownerId, audience: "TENANT", tenantId: t.id, staffId: null };
  } else {
    const a = await currentActor();
    if (!a) return NextResponse.json({ error: "login" }, { status: 401 });
    owner = { ownerId: a.owner.id, audience: "TEAM", tenantId: null, staffId: a.staff?.id ?? null };
  }
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh, auth, userAgent, ...owner },
    update: { p256dh, auth, userAgent, ...owner, failCount: 0 },
  });
  return NextResponse.json({ ok: true });
}
