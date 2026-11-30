import { db } from "@/lib/db";

/**
 * The tenant's own home-screen app: opening it goes straight to this tenant's page (the secret link is the key,
 * so it opens with no login), with the Neravu mark as its icon.
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) return new Response("Not found", { status: 404 });
  const t =
    (await db.tenant.findUnique({ where: { payToken: token }, select: { property: { select: { name: true } }, owner: { select: { businessName: true } } } })) ??
    (await db.joinRequest.findUnique({ where: { payToken: token }, select: { property: { select: { name: true } }, owner: { select: { businessName: true } } } }));
  if (!t) return new Response("Not found", { status: 404 });
  const pg = t.owner.businessName ?? t.property.name;
  const manifest = {
    id: `/pay/${token}`,
    name: `${pg} · My PG`.slice(0, 45),
    short_name: "My PG",
    description: "Rent, receipts and requests for your PG.",
    start_url: `/pay/${token}`,
    scope: `/pay/${token}`,
    display: "standalone",
    background_color: "#f5f6f8",
    theme_color: "#0f4a40",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "private, no-store" } });
}
