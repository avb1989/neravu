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
import { FixerShareLink } from "@/components/fixer-share-link";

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
        transcript: true,
        translatedTranscript: true,
        scheduledAt: true,
        assignedStaffId: true,
        assignedVendorName: true,
        assignedVendorPhone: true,
        fixerAccessToken: true,
        estimatedCost: true,
        actualCost: true,
        approvalStatus: true,
        completionNote: true,
        reportedByName: true,
        createdAt: true,
        updates: { orderBy: { createdAt: "desc" }, take: 8, select: { id: true, authorName: true, authorRole: true, message: true, status: true, tenantVisible: true, createdAt: true } },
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
            <Field label="Property">
              <select name="propertyId" className="input" defaultValue="">
                <option value="">Select property (optional)</option>
                {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
              </select>
            </Field>
            <Field label="Voice note (optional)"><AudioNote /></Field>
            <Field label="Transcript (optional)"><textarea name="transcript" className="input min-h-20" maxLength={3000} /></Field>
            <Field label={t("whichTenant")}>
              <select name="tenantId" className="input" defaultValue="">
                <option value="">{t("anyone")} — proactive / common-area issue</option>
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
                    <p className="text-sm text-muted">
                      {[c.tenant?.name, c.property?.name, fmtDate(c.createdAt, lang)].filter(Boolean).join(" · ")}
                    </p>
                    {c.details && <p className="mt-1 text-sm">{c.details}</p>}
                    <p className="mt-1 text-xs text-muted">
                      {c.reportedByName ? "Reported by " + c.reportedByName + " · " : ""}
                      {c.assignedStaffId ? "Internal staff assigned" : c.assignedVendorName ? "Fixer: " + c.assignedVendorName : "Unassigned"}
                      {c.scheduledAt ? " · Visit " + fmtDate(c.scheduledAt, lang) : ""}
                      {c.estimatedCost !== null ? " · Estimate ₹" + c.estimatedCost.toLocaleString("en-IN") : ""}
                      {c.actualCost !== null ? " · Actual ₹" + c.actualCost.toLocaleString("en-IN") : ""}
                    </p>
                    {c.approvalStatus === "PENDING" && <Badge tone="amber">Awaiting owner approval</Badge>}
                    {c.updates.length > 0 && <div className="mt-2 space-y-2 border-l-2 border-brand-200 pl-3">
                      {c.updates.map(update => <div key={update.id}>
                        <p className="text-sm">{update.message}</p>
                        <p className="text-xs text-muted">{update.authorName} · {fmtDate(update.createdAt, lang)}{update.tenantVisible ? "" : " · Internal"}</p>
                      </div>)}
                    </div>}
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-sm">
                      {c.source === "TENANT" && <Badge tone="green">{t("cmpFromTenant")}</Badge>}{c.source === "CARETAKER" && <Badge tone="amber">Caretaker reported</Badge>}{c.source === "OWNER" && <Badge>Owner reported</Badge>}
                      {c.photoMime && <PhotoThumb src={`/complaints/${c.id}/photo`} alt={t("cmpPhoto")} className="h-14 w-14" />}
                      {c.videoMime && (
                        <video src={`/complaints/${c.id}/video`} controls playsInline preload="metadata" className="h-32 max-w-56 rounded-lg bg-black" aria-label={t("cmpVideo")} data-testid="complaint-video" />
                      )}
                      {c.audioMime && <audio src={"/complaints/" + c.id + "/audio"} controls preload="none" className="mt-2 max-w-full" />}
                      {c.transcript && <p className="mt-2 text-sm"><strong>Transcript:</strong> {c.transcript}</p>}
                      {c.translatedTranscript && <p className="mt-1 text-sm"><strong>Translation:</strong> {c.translatedTranscript}</p>}
                      {c.status === "RESOLVED" && c.tenant?.phone && (
                        <a
                          className="text-brand-600 underline"
                          target="_blank"
                          rel="noreferrer"
                          href={`https://wa.me/${whatsappNumber(c.tenant.phone)}?text=${encodeURIComponent(
                            makeT(asLang(c.tenant.language ?? lang))("cmpFixedMsg", { name: c.tenant.name.split(" ")[0], what: c.title }),
                          )}`}
                        >
                          {t("cmpTellFixed")}
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="w-full">
                    <ComplaintControls id={c.id} status={c.status} canDelete={role === "OWNER"} />
                    <MaintenanceTicketActions id={c.id} status={c.status} staff={staff} role={role} approvalStatus={c.approvalStatus} approvalLimit={owner.maintenanceApprovalLimit} />
                    {c.fixerAccessToken && c.approvalStatus !== "PENDING" && <FixerShareLink token={c.fixerAccessToken} phone={c.assignedVendorPhone} />}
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
