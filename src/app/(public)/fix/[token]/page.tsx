import { getT } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { externalFixerUpdate } from "@/app/actions/complaints";
import { ActionForm } from "@/components/action-form";
import { Card, Field } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import type { MsgKey } from "@/lib/i18n";

export const metadata = { title: "Maintenance work order" };

/** A secure, single-ticket work order for an external fixer. No Neravu login required. */
export default async function FixerWorkOrder({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { t } = await getT();
  if (!/^[a-f0-9]{48}$/.test(token)) notFound();
  const ticket = await db.complaint.findFirst({
    where: { fixerAccessToken: token },
    select: { title: true, details: true, status: true, createdAt: true, scheduledAt: true, audioMime: true, property: { select: { name: true, address: true } }, tenant: { select: { name: true } }, updates: { where: { authorRole: "FIXER" }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, message: true, status: true, createdAt: true } } },
  });
  if (!ticket) notFound();
  return <main className="mx-auto min-h-screen max-w-xl space-y-4 bg-page px-4 py-8">
    <div><p className="text-xs font-semibold uppercase tracking-wide text-brand-700">{t("mtWorkOrderHead")}</p><h1 className="mt-1 text-2xl font-bold text-brand-900">{ticket.title}</h1></div>
    <Card>
      <p className="text-sm text-muted">{t("cmpProperty")}</p><p className="font-semibold">{ticket.property?.name ?? t("mtPgProperty")}</p>
      {ticket.property?.address && <p className="text-sm text-muted">{ticket.property.address}</p>}
      {ticket.details && <p className="mt-3 whitespace-pre-wrap text-sm">{ticket.details}</p>}
      {ticket.audioMime && <div className="mt-3"><p className="mb-1 text-sm font-semibold">{t("mtVoiceFromReporter")}</p><audio src={"/fix/" + token + "/audio"} controls preload="none" className="max-w-full" /></div>}
      {ticket.tenant && <p className="mt-2 text-sm text-muted">{t("mtTenantLine", { name: ticket.tenant.name })}</p>}
      {ticket.scheduledAt && <p className="mt-2 text-sm font-semibold">{t("cmpVisit", { date: fmtDate(ticket.scheduledAt) })}</p>}
      <p className="mt-2 text-xs text-muted">{t("mtCurrentStatus", { status: t(`cmp_${ticket.status}` as MsgKey) })}</p>
    </Card>
    <Card title={t("mtProgressTitle")}>
      <ActionForm action={externalFixerUpdate.bind(null, token)} submitLabel={t("mtSendUpdate")} submitClassName="btn-primary w-full justify-center">
        <Field label={t("mtWhatHappening")}><textarea name="message" className="input min-h-24" required maxLength={1000} placeholder={t("mtProgressPh")} /></Field>
        <Field label={t("statusLabel")}><select name="status" className="input" defaultValue={ticket.status === "OPEN" ? "ASSIGNED" : ticket.status}>
          {["ASSIGNED","SCHEDULED","IN_PROGRESS","ON_HOLD","COMPLETED"].map(s=><option key={s} value={s}>{t(`cmp_${s}` as MsgKey)}</option>)}
        </select></Field>
      </ActionForm>
    </Card>
    {ticket.updates.length > 0 && <Card title={t("mtRecentTitle")}><div className="space-y-3">{ticket.updates.map(u=><div key={u.id}><p className="text-sm">{u.message}</p><p className="text-xs text-muted">{u.status ? t(`cmp_${u.status}` as MsgKey) : ""} · {fmtDate(u.createdAt)}</p></div>)}</div></Card>}
    <p className="text-center text-xs text-muted">{t("mtLinkPrivate")}</p>
  </main>;
}
