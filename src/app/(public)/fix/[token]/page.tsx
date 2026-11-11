import { getT } from "@/lib/i18n/server";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { externalFixerUpdate } from "@/app/actions/complaints";
import { ActionForm } from "@/components/action-form";
import { Card, Field } from "@/components/ui";
import { fmtDate } from "@/lib/format";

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
    <div><p className="text-xs font-semibold uppercase tracking-wide text-brand-700">NERAVU · WORK ORDER</p><h1 className="mt-1 text-2xl font-bold text-brand-900">{ticket.title}</h1></div>
    <Card>
      <p className="text-sm text-muted">Property</p><p className="font-semibold">{ticket.property?.name ?? "PG property"}</p>
      {ticket.property?.address && <p className="text-sm text-muted">{ticket.property.address}</p>}
      {ticket.details && <p className="mt-3 whitespace-pre-wrap text-sm">{ticket.details}</p>}
      {ticket.audioMime && <div className="mt-3"><p className="mb-1 text-sm font-semibold">Voice note from reporter</p><audio src={"/fix/" + token + "/audio"} controls preload="none" className="max-w-full" /></div>}
      {ticket.tenant && <p className="mt-2 text-sm text-muted">Tenant: {ticket.tenant.name}</p>}
      {ticket.scheduledAt && <p className="mt-2 text-sm font-semibold">Visit: {fmtDate(ticket.scheduledAt)}</p>}
      <p className="mt-2 text-xs text-muted">Current status: {ticket.status.replaceAll("_"," ")}</p>
    </Card>
    <Card title={t("mtProgressTitle")}>
      <ActionForm action={externalFixerUpdate.bind(null, token)} submitLabel="Send update" submitClassName="btn-primary w-full justify-center">
        <Field label="What is happening?"><textarea name="message" className="input min-h-24" required maxLength={1000} placeholder={t("mtProgressPh")} /></Field>
        <Field label="Status"><select name="status" className="input" defaultValue={ticket.status === "OPEN" ? "ASSIGNED" : ticket.status}>
          {["ASSIGNED","SCHEDULED","IN_PROGRESS","ON_HOLD","COMPLETED"].map(s=><option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}
        </select></Field>
      </ActionForm>
    </Card>
    {ticket.updates.length > 0 && <Card title={t("mtRecentTitle")}><div className="space-y-3">{ticket.updates.map(u=><div key={u.id}><p className="text-sm">{u.message}</p><p className="text-xs text-muted">{u.status?.replaceAll("_"," ")} · {fmtDate(u.createdAt)}</p></div>)}</div></Card>}
    <p className="text-center text-xs text-muted">This link is private to this work order. Do not forward it to anyone else.</p>
  </main>;
}
