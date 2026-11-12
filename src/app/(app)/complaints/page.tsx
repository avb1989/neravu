import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { fmtDate, whatsappNumber } from "@/lib/format";
import { asLang, makeT } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { createComplaint } from "@/app/actions/complaints";
import { ActionForm } from "@/components/action-form";
import { ComplaintControls } from "@/components/complaint-controls";
import { PhotoThumb } from "@/components/photo-lightbox";
import { VoiceInput } from "@/components/voice-input";
import { AudioNote } from "@/components/audio-note";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { MaintenanceTicketActions } from "@/components/maintenance-ticket-actions";
import { TellTenantButton } from "@/components/tell-tenant-button";
import { WhatsAppIcon } from "@/components/icons";

export const metadata = { title: "Complaints" };

export default async function ComplaintsPage() {
  const { owner, role } = await requireActor();
  const { t, lang } = await getT();
  const [complaints, tenants, properties, staff] = await Promise.all([
    db.complaint.findMany({
      where: { ownerId: owner.id },
      // Not the photo itself: that is loaded only when someone opens it.
      select: {
        id: true,
        title: true,
        details: true,
        status: true,
        source: true,
        photoMime: true,
        videoMime: true,
        audioMime: true,
        translatedTranscript: true,
        scheduledAt: true,
        assignedStaffId: true,
        assignedVendorName: true,
        assignedVendorPhone: true,
        estimatedCost: true,
        actualCost: true,
        approvalStatus: true,
        completionNote: true,
        reportedByName: true,
        createdAt: true,
        updates: { orderBy: { createdAt: "desc" }, take: 8, select: { id: true, authorName: true, authorRole: true, message: true, status: true, tenantVisible: true, photoMime: true, createdAt: true } },
        tenant: { select: { name: true, phone: true, language: true } },
        property: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.tenant.findMany({
      where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, name: true, propertyId: true },
      orderBy: { name: "asc" },
    }),
    db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.staff.findMany({ where: { ownerId: owner.id, active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const open = (c: { status: string }) => c.status !== "RESOLVED";
  const sorted = [...complaints.filter(open), ...complaints.filter((c) => !open(c))];

  return (
    <>
      <PageHeader title={t("complaintsTitle")} subtitle={t("complaintsSub")} />
      <div className="space-y-4">
        <div>
          <SheetButton label={"+ " + t("logComplaint")} title={t("logComplaint")} className="btn-primary">
          <ActionForm action={createComplaint} submitLabel={t("save")} cols resetOnSuccess>
            <Field label={t("complaintTitleLabel")}>
              <VoiceInput name="title" required maxLength={200} />
            </Field>
            <Field label={t("complaintDetails")}>
              <VoiceInput name="details" maxLength={1000} />
            </Field>
            <Field label={t("cmpProperty")}>
              <select name="propertyId" className="input" defaultValue="">
                <option value="">{t("cmpSelectProp")}</option>
                {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
              </select>
            </Field>
            <Field label={t("cmpVoiceNote")}><AudioNote /></Field>
            <Field label={t("whichTenant")}>
              <select name="tenantId" className="input" defaultValue="">
                <option value="">{t("anyone")} — {t("cmpProactive")}</option>
                {tenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.name}
                  </option>
                ))}
              </select>
            </Field>
          </ActionForm>
        </SheetButton>
          </div>
        <div className="space-y-3">
          {sorted.length === 0 ? (
            <EmptyState title={t("noComplaints")} />
          ) : (
            sorted.map((c) => (
              <Card key={c.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {c.title}{" "}
                      <Badge tone={c.status === "RESOLVED" ? "green" : c.status === "IN_PROGRESS" ? "amber" : "red"}>
                        {t(`cmp_${c.status}` as MsgKey)}
                      </Badge>
                    </p>
                    {c.details && <p className="mt-1 text-sm">{c.details}</p>}
                    <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
                      {[
                        [t("colTenant"), c.tenant?.name],
                        [t("colProperty"), c.property?.name],
                        [t("date"), fmtDate(c.createdAt, lang)],
                        [t("colReportedBy"), c.reportedByName],
                        [t("colAssignedTo"), c.assignedStaffId ? t("cmpInternalAssigned") : c.assignedVendorName ? c.assignedVendorName : t("cmpUnassigned")],
                        [t("colVisit"), c.scheduledAt ? fmtDate(c.scheduledAt, lang) : null],
                        [t("colEstimate"), c.estimatedCost !== null ? "₹" + c.estimatedCost.toLocaleString("en-IN") : null],
                        [t("colActualCost"), c.actualCost !== null ? "₹" + c.actualCost.toLocaleString("en-IN") : null],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
                          <dd className="text-ink">{value || "—"}</dd>
                        </div>
                      ))}
                    </dl>
                    {c.approvalStatus === "PENDING" && <Badge tone="amber">{t("cmpAwaiting")}</Badge>}
                    {c.updates.length > 0 && <div className="mt-2 space-y-2 border-l-2 border-brand-200 pl-3">
                      {c.updates.map(update => <div key={update.id}>
                        <p className="text-sm">{update.authorRole === "FIXER" && <Badge tone="amber">{t("cmpFromFixer")}</Badge>} {update.message}</p>
                        {update.photoMime && <PhotoThumb src={`/complaints/${c.id}/update/${update.id}/photo`} alt={t("cmpFixerPhoto")} className="mt-1 h-14 w-14" />}
                        <p className="text-xs text-muted">{update.authorName} · {fmtDate(update.createdAt, lang)}{update.tenantVisible ? "" : " · " + t("cmpInternalTag")}</p>
                        {update.authorRole === "FIXER" && !update.tenantVisible && <TellTenantButton updateId={update.id} />}
                      </div>)}
                    </div>}
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                      {c.source === "TENANT" && <Badge tone="green">{t("cmpFromTenant")}</Badge>}{c.source === "CARETAKER" && <Badge tone="amber">{t("cmpCaretakerReported")}</Badge>}{c.source === "OWNER" && <Badge>{t("cmpOwnerReported")}</Badge>}
                      {c.photoMime && <PhotoThumb src={`/complaints/${c.id}/photo`} alt={t("cmpPhoto")} className="h-14 w-14" />}
                      {c.videoMime && (
                        <video src={`/complaints/${c.id}/video`} controls playsInline preload="metadata" className="h-32 max-w-56 rounded-lg bg-black" aria-label={t("cmpVideo")} data-testid="complaint-video" />
                      )}
                      {c.audioMime && <audio src={"/complaints/" + c.id + "/audio"} controls preload="none" className="mt-2 max-w-full" />}
                      {c.translatedTranscript && <p className="mt-1 text-sm"><strong>{t("cmpTranslation")}</strong> {c.translatedTranscript}</p>}
                      {c.status === "RESOLVED" && c.tenant?.phone && (
                        <a
                          className="btn-wa btn-sm"
                          target="_blank"
                          rel="noreferrer"
                          href={`https://wa.me/${whatsappNumber(c.tenant.phone)}?text=${encodeURIComponent(
                            makeT(asLang(c.tenant.language ?? lang))("cmpFixedMsg", { name: c.tenant.name.split(" ")[0], what: c.title }),
                          )}`}
                        >
                          <WhatsAppIcon className="h-4 w-4" /> {t("cmpTellFixed")}
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="w-full">
                    <ComplaintControls id={c.id} status={c.status} canDelete={role === "OWNER"} />
                    <MaintenanceTicketActions id={c.id} status={c.status} staff={staff} role={role} approvalStatus={c.approvalStatus} approvalLimit={owner.maintenanceApprovalLimit} />
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </>
  );
}
