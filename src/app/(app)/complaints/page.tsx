import { VoicePlayer } from "@/components/voice-player";
import Link from "next/link";
import { db } from "@/lib/db";
import { can, requireActor } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { createComplaint } from "@/app/actions/complaints";
import { appOrigin } from "@/lib/url";
import { WAITING_DAYS, daysSince, shareText } from "@/lib/repairs";
import { ActionForm } from "@/components/action-form";
import { PhotoThumb } from "@/components/photo-lightbox";
import { VoiceInput } from "@/components/voice-input";
import { AudioNote } from "@/components/audio-note";
import { Badge, Card, Field, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { CloseRepair, ForwardRepair, RepairQuick } from "@/components/repair-actions";

export const metadata = { title: "Repairs" };

type RepairFilter = "all" | "open" | "assigned" | "waiting" | "closed";
const REPAIR_FILTERS: RepairFilter[] = ["all", "open", "assigned", "waiting", "closed"];

export default async function ComplaintsPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const sp = await searchParams;
  const actor = await requireActor();
  const { owner, role } = actor;
  // Forwarding, closing and reopening are for the owner, managers and caretakers.
  const canManage = can(actor, "repairs.manage");
  const { t, lang } = await getT();
  const origin = await appOrigin();
  const [complaints, tenants, properties, fixers] = await Promise.all([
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
        assignedVendorName: true,
        assignedVendorPhone: true,
        forwardedAt: true,
        actualCost: true,
        completionNote: true,
        closedByName: true,
        resolvedAt: true,
        expenseId: true,
        shareToken: true,
        reportedByName: true,
        createdAt: true,
        updates: { orderBy: { createdAt: "desc" }, take: 3, select: { id: true, authorName: true, message: true, createdAt: true } },
        tenant: { select: { name: true, bed: { select: { room: { select: { number: true } } } } } },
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
    db.fixer.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true, phone: true, trade: true }, orderBy: { name: "asc" } }),
  ]);
  // The list always opens on All, unless the link or the owner picked a status. Nothing is remembered from the last visit.
  const filter: RepairFilter = REPAIR_FILTERS.includes(sp.f as RepairFilter) ? (sp.f as RepairFilter) : "all";
  const open = complaints.filter((c) => c.status === "OPEN");
  const assigned = complaints.filter((c) => c.status === "FIXER_ASSIGNED");
  const waitingLong = assigned.filter((c) => daysSince(c.forwardedAt) >= WAITING_DAYS);
  const closed = complaints.filter((c) => c.status === "CLOSED");
  const allSections: { key: "OPEN" | "FIXER_ASSIGNED" | "CLOSED"; title: string; items: typeof complaints }[] = [
    { key: "OPEN", title: t("rpSecOpen"), items: open },
    { key: "FIXER_ASSIGNED", title: t("rpSecAssigned"), items: assigned },
    { key: "CLOSED", title: t("rpSecClosed"), items: closed.slice(0, 15) },
  ];
  // All shows the three groups, closed ones capped to the latest 15. A status shows only its own repairs.
  const sections =
    filter === "open" ? [allSections[0]]
    : filter === "assigned" ? [allSections[1]]
    : filter === "waiting" ? [{ key: "FIXER_ASSIGNED" as const, title: t("rpFWaiting", { days: WAITING_DAYS }), items: waitingLong }]
    : filter === "closed" ? [{ ...allSections[2], items: closed.slice(0, 100) }]
    : allSections;
  const chips: { key: RepairFilter; label: string; n: number | null }[] = [
    { key: "all", label: t("ptAll"), n: null },
    { key: "open", label: t("rpSecOpen"), n: open.length },
    { key: "assigned", label: t("rpSecAssigned"), n: assigned.length },
    { key: "waiting", label: t("rpFWaiting", { days: WAITING_DAYS }), n: waitingLong.length },
    { key: "closed", label: t("rpSecClosed"), n: closed.length },
  ];
  const chip = (on: boolean) => `whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`;
  const message = (c: (typeof complaints)[number]) =>
    shareText({
      pg: owner.businessName ?? c.property?.name ?? owner.name,
      room: c.tenant?.bed?.room.number ?? null,
      title: c.title,
      details: c.details,
      link: `${origin}/r/${c.shareToken}`,
      template: (v) => t("rpShareMsg", v),
      placeTemplate: (n) => t("rpPlace", { n }),
    });

  return (
    <>
      <PageHeader title={t("complaintsTitle")} subtitle={t("complaintsSub")} />
      <div className="space-y-4">
        <div>
          <SheetButton label={"+ " + t("logComplaint")} title={t("logComplaint")} className="btn-primary" testid="log-repair">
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
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("complaintsTitle")} data-testid="repair-filters">
          {chips.map((c) => (
            <Link key={c.key} href={c.key === "all" ? "/complaints" : `/complaints?f=${c.key}`} className={chip(filter === c.key)} aria-current={filter === c.key ? "true" : undefined} data-testid={`chip-${c.key}`}>
              {c.label}{c.n ? ` ${c.n}` : ""}
            </Link>
          ))}
        </div>
        {sections.map((sec) => (
          <section key={sec.key} data-testid={`sec-${sec.key}`}>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">
              {sec.title} <span className="ml-1 rounded-full bg-white px-2 py-0.5 text-xs ring-1 ring-line">{sec.items.length}</span>
            </h2>
            {sec.items.length === 0 ? (
              <p className="rounded-xl bg-white px-4 py-3 text-sm text-muted ring-1 ring-line">{t("rpNone")}</p>
            ) : (
              <div className="space-y-3">
                {sec.items.map((c) => {
                  const waiting = c.status === "FIXER_ASSIGNED" ? daysSince(c.forwardedAt) : 0;
                  return (
                    <Card key={c.id}>
                      <div className="flex flex-wrap items-start justify-between gap-3" data-testid="repair-card" data-status={c.status}>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">
                            {c.title}{" "}
                            <Badge tone={c.status === "CLOSED" ? "green" : c.status === "FIXER_ASSIGNED" ? "amber" : "red"}>{t(`cmp_${c.status}` as MsgKey)}</Badge>
                          </p>
                          {c.details && <p className="mt-1 text-sm">{c.details}</p>}
                          <p className="mt-1 text-sm text-muted">
                            {[c.tenant?.name, c.tenant?.bed?.room.number ? t("rpPublicRoom", { n: c.tenant.bed.room.number }) : null, c.property?.name, fmtDate(c.createdAt, lang)].filter(Boolean).join(" · ")}
                            {c.reportedByName && c.source !== "TENANT" ? ` · ${c.reportedByName}` : ""}
                          </p>
                          <div className="mt-2 flex flex-wrap items-start gap-3">
                            {c.photoMime && <PhotoThumb src={`/complaints/${c.id}/photo`} alt={t("cmpPhoto")} className="h-14 w-14" />}
                            {c.videoMime && <video src={`/complaints/${c.id}/video`} controls playsInline preload="metadata" className="h-32 max-w-56 rounded-lg bg-black" aria-label={t("cmpVideo")} data-testid="complaint-video" />}
                            {c.audioMime && <VoicePlayer src={`/complaints/${c.id}/audio`} cantPlay={t("mtAudioCantPlay")} />}
                          </div>
                          {c.translatedTranscript && <p className="mt-1 text-sm"><strong>{t("cmpTranslation")}</strong> {c.translatedTranscript}</p>}
                          {c.status !== "OPEN" && c.assignedVendorName && (
                            <p className="mt-2 text-sm">
                              <span className="font-semibold">{t("rpFixerLine", { name: c.assignedVendorName })}</span>
                              {c.assignedVendorPhone && (
                                <>
                                  {" · "}
                                  <a className="text-brand-600 underline" href={`tel:${c.assignedVendorPhone}`}>{c.assignedVendorPhone}</a>
                                </>
                              )}
                              {c.forwardedAt ? ` · ${t("rpForwardedOn", { date: fmtDate(c.forwardedAt, lang) })}` : ""}
                            </p>
                          )}
                          {waiting >= WAITING_DAYS && <p className="mt-1"><Badge tone="amber">{t("rpWaiting", { n: String(waiting) })}</Badge></p>}
                          {c.status === "CLOSED" && (
                            <div className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-sm" data-testid="closed-summary">
                              <p className="font-semibold text-brand-700">
                                {c.expenseId && c.actualCost ? t("rpClosedCost", { amt: c.actualCost.toLocaleString("en-IN") }) : t("rpClosedNoCost")}
                                {c.closedByName ? ` · ${c.closedByName}` : ""}
                                {c.resolvedAt ? ` · ${fmtDate(c.resolvedAt, lang)}` : ""}
                              </p>
                              {c.completionNote && <p className="mt-1">{c.completionNote}</p>}
                              {c.expenseId && (
                                <p className="mt-1 flex items-center gap-3">
                                  <PhotoThumb src={`/expenses/${c.expenseId}/bill`} alt={t("rpBill")} className="h-12 w-12" />
                                  <Link href={`/expenses/${c.expenseId}`} className="text-brand-600 underline">{t("rpOpenExpense")}</Link>
                                </p>
                              )}
                            </div>
                          )}
                          {c.updates.length > 0 && (
                            <div className="mt-2 space-y-0.5 border-l-2 border-brand-200 pl-3 text-xs text-muted">
                              {c.updates.map((u) => <p key={u.id}>{u.message} · {u.authorName} · {fmtDate(u.createdAt, lang)}</p>)}
                            </div>
                          )}
                        </div>
                        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
                          {canManage && c.status !== "CLOSED" && <ForwardRepair id={c.id} message={message(c)} fixers={fixers} again={c.status === "FIXER_ASSIGNED"} />}
                          {canManage && c.status !== "CLOSED" && <CloseRepair id={c.id} pg={c.property?.name ?? owner.businessName ?? owner.name} />}
                          <RepairQuick id={c.id} status={c.status} canManage={canManage} canDelete={role === "OWNER"} />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
