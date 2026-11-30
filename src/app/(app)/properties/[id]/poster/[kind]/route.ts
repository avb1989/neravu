import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { appOrigin } from "@/lib/url";
import { contentDisposition, posterFileName } from "@/lib/poster-filename";
import { propertyReady } from "@/lib/property-ready";
import { isPosterKind, renderPosterPdf, renderPosterPng } from "@/lib/reception-poster";

export const maxDuration = 60;

/** A reception poster for this property (4 x 6 inches): ?format=pdf (default, for printing) or png. Those who manage rooms can open it. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  const { id, kind } = await params;
  const owner = await requireCap("rooms.manage");
  if (!isPosterKind(kind)) return new Response("Not found", { status: 404 });
  const property = await db.property.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, name: true } });
  const phone = owner.phone ?? null;
  if (!property) return new Response("Not found", { status: 404 });
  // The poster for people who already live here works only once the PG is set up (rooms, beds, rent).
  if (kind === "stay" && !(await propertyReady(property.id)).ready) return new Response("Set up rooms, beds and rent first", { status: 409 });
  const link = kind === "enquiry" ? `${await appOrigin()}/enquire/${property.id}` : `${await appOrigin()}/join/${property.id}${kind === "stay" ? "?stay=1" : ""}`;
  const png = new URL(req.url).searchParams.get("format") === "png";
  // "current tenant qr-<PG name>-<owner name>", "new tenant qr-..." for people moving in, "enquiry qr-..." for people asking.
  const fileName = posterFileName(kind, property.name, owner.name, png ? "png" : "pdf");
  const body = png ? await renderPosterPng(kind, link, property.name, phone) : await renderPosterPdf(kind, link, property.name, phone);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": png ? "image/png" : "application/pdf",
      "Content-Disposition": contentDisposition(new URL(req.url).searchParams.get("show") ? "inline" : "attachment", fileName),
      "Cache-Control": "private, no-store",
    },
  });
}
