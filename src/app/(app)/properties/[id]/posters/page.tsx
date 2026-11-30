import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { propertyReady } from "@/lib/property-ready";
import { Card, PageHeader } from "@/components/ui";
import { FileDownload } from "@/components/file-download";
import { AttachmentButton } from "@/components/photo-lightbox";
import { posterFileName, type PosterFileKind } from "@/lib/poster-filename";

export const metadata = { title: "Reception posters" };

/** The three 4 x 6 inch posters for this PG's reception (enquiry, new tenant, existing tenant), ready to download and print. */
export default async function PostersPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const property = await db.property.findFirst({ where: { id, ownerId: owner.id }, select: { id: true, name: true } });
  if (!property) notFound();
  const ready = (await propertyReady(property.id)).ready;
  const posters = [
    { kind: "enquiry", title: t("posterEnq"), sub: t("posterEnqSub"), ok: true },
    { kind: "new", title: t("posterNew"), sub: t("posterNewSub"), ok: true },
    { kind: "stay", title: t("posterStay"), sub: t("posterStaySub"), ok: ready },
  ];
  return (
    <>
      <PageHeader back={{ href: `/properties/${property.id}`, label: property.name }} title={t("postersTitle")} subtitle={t("postersSub")} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posters.map((p) => (
          <Card key={p.kind}>
            <div className="space-y-3" data-testid={`poster-${p.kind}`}>
              <p className="font-semibold text-brand-900">{p.title}</p>
              <p className="text-sm text-muted">{p.sub}</p>
              {p.ok ? (
                <>
                  {/* Tap the poster to look at it big: the popup has a cross, zoom, and the Back button closes it. */}
                  <AttachmentButton src={`/properties/${property.id}/poster/${p.kind}?format=png&show=1`} alt={p.title} className="mx-auto block w-full max-w-[260px] cursor-zoom-in" testid={`poster-${p.kind}-view`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/properties/${property.id}/poster/${p.kind}?format=png&show=1`} alt={p.title} width={400} height={600} loading="lazy" className="aspect-[2/3] w-full rounded-xl border border-line" />
                  </AttachmentButton>
                  <p className="text-center text-xs text-muted">{t("posterTapZoom")}</p>
                  {/* Downloads stay on this screen: the file is fetched here and saved by the phone. */}
                  <div className="grid grid-cols-2 gap-2">
                    <FileDownload href={`/properties/${property.id}/poster/${p.kind}`} fileName={posterFileName(p.kind as PosterFileKind, property.name, owner.name, "pdf")} mime="application/pdf" testid={`poster-${p.kind}-pdf`}>{t("posterPdf")}</FileDownload>
                    <FileDownload href={`/properties/${property.id}/poster/${p.kind}?format=png`} fileName={posterFileName(p.kind as PosterFileKind, property.name, owner.name, "png")} mime="image/png" className="btn-secondary justify-center" testid={`poster-${p.kind}-png`}>{t("posterPng")}</FileDownload>
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-marigold-100 p-3 text-sm text-brand-900" data-testid="poster-not-ready">{t("posterNotReady")}</p>
              )}
            </div>
          </Card>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted">{t("posterHelp")}</p>
    </>
  );
}
