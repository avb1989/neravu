import { genderKey } from "@/components/gender-field";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { fmtDate, whatsappNumber } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { AttachmentButton, PhotoThumb } from "@/components/photo-lightbox";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { rejectJoin } from "@/app/actions/join";
import { WhatsAppIcon } from "@/components/icons";
import { pickRooms } from "@/lib/rooms";
import { roomFits } from "@/lib/room-status";

export const metadata = { title: "New joiners" };

export default async function JoiningPage() {
  const owner = await requireCap("tenants.manage");
  const { t, lang } = await getT();
  const requests = await db.joinRequest.findMany({
    where: { ownerId: owner.id, status: "PENDING" },
    include: { property: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const rooms = await pickRooms(owner.id);
  return (
    <>
      <PageHeader
        back={{ href: "/tenants", label: t("tenantsTitle") }}
        title={t("joiningTitle")}
        subtitle={t("joiningSub")}
      />
      {requests.length === 0 ? (
        <EmptyState title={t("joiningNone")} body={t("joiningNoneBody")} />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <Card key={r.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-brand-900">{r.name}</p>
                  <p className="text-sm text-muted">
                    <a href={`tel:${r.phone}`} className="hover:underline">
                      {r.phone}
                    </a>{" "}
                    · {r.property.name} · {t("joiningFilledOn", { date: fmtDate(r.createdAt, lang) })}
                  </p>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                    <dt className="text-muted">{t("idProof")}</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      {r.idPhotoMime === "application/pdf" ? (
                        <AttachmentButton src={`/tenants/joining/${r.id}/id-photo`} alt={t("idSeePhoto")} kind="pdf" className="grid h-12 w-16 place-items-center rounded-lg border border-line text-xs font-bold text-red-700">
                          📄 PDF
                        </AttachmentButton>
                      ) : (
                        r.idPhotoMime && <PhotoThumb src={`/tenants/joining/${r.id}/id-photo`} alt={t("idSeePhoto")} className="h-12 w-16" />
                      )}
                      <span>{r.idNumber ? `${r.idType ?? "ID"} · ${r.idNumber}` : r.idPhotoMime ? t("idNotRead") : "—"}</span>
                    </dd>
                    {genderKey(r.gender) && (
                      <>
                        <dt className="text-muted">{t("gender")}</dt>
                        <dd data-testid="joiner-gender">{t(genderKey(r.gender)!)}</dd>
                      </>
                    )}
                    {(r.gender === "MALE" || r.gender === "FEMALE") && (() => {
                      const fit = rooms.filter((x) => x.propertyId === r.propertyId && roomFits(x, r.gender));
                      const beds = fit.reduce((n, x) => n + x.beds.filter((b) => !b.filled).length, 0);
                      return (
                        <>
                          <dt className="text-muted">{t("joinFitLabel")}</dt>
                          <dd data-testid="joiner-fit">{beds > 0 ? t("joinFitLine", { beds, rooms: fit.length }) : t("joinFitNone")}</dd>
                        </>
                      );
                    })()}
                    {r.occupation && (
                      <>
                        <dt className="text-muted">{t("occupation")}</dt>
                        <dd>{r.occupation}</dd>
                      </>
                    )}
                    {r.emergencyName && (
                      <>
                        <dt className="text-muted">{t("emergencyName")}</dt>
                        <dd>
                          {r.emergencyName}
                          {r.emergencyPhone ? ` · ${r.emergencyPhone}` : ""}
                        </dd>
                      </>
                    )}
                  </dl>
                </div>
                <a
                  className="btn-wa btn-sm"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://wa.me/${whatsappNumber(r.phone)}`}
                >
                  <WhatsAppIcon className="h-4 w-4" /> {t("whatsapp")}
                </a>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-3">
                <Link href={`/tenants/new?join=${r.id}`} className="btn-primary">
                  {t("joiningApprove")}
                </Link>
                <ActionForm
                  action={async () => {
                    "use server";
                    await rejectJoin(r.id);
                    return undefined;
                  }}
                  submitLabel={t("joiningReject")}
                  submitClassName="btn-secondary"
                  className="inline"
                  confirm={t("joiningRejectConfirm")}
                />
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
