import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ownerUsage, STAGES } from "@/lib/admin-stats";
import { ownerCode, propertyCode } from "@/lib/ids";
import { rupees } from "@/lib/format";
import { isUpiMode } from "@/lib/pay-mode";
import { resetOwnerPassword, saveOwnerAdmin, setOwnerPaused, setOwnerUpiAppLink } from "@/app/actions/admin";
import { ActionForm } from "@/components/action-form";
import { ActionButton } from "@/components/today-actions";
import { Badge, Card } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin owner" };

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 16).replace("T", " ") : "never");

export default async function AdminOwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = await db.owner.findUnique({
    where: { id },
    select: {
      id: true, ownerNo: true, name: true, businessName: true, phone: true, email: true, createdAt: true, lastLoginAt: true, language: true, upiId: true, paymentMode: true, upiAppLink: true,
      autoReminders: true, remindersTurnedOn: true, houseRules: true, autoReceipts: true, payConfirm: true, adminStage: true, adminNote: true, onboardedBy: true, blockedAt: true, emailVerifiedAt: true,
    },
  });
  if (!o) notFound();
  const [usage, properties, staff, logs] = await Promise.all([
    ownerUsage(),
    db.property.findMany({ where: { ownerId: id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, city: true, propertyNo: true, _count: { select: { rooms: true } } } }),
    db.staff.findMany({ where: { ownerId: id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, phone: true, roles: true, active: true, lastLoginAt: true } }),
    db.adminLog.findMany({ where: { target: id }, orderBy: { at: "desc" }, take: 8 }),
  ]);
  const u = usage(id);
  // Before handing an account to an owner: what must be in place, and what is nice to have. Owners only run the PG, so set-up is done by hand.
  const must: [string, boolean][] = [
    ["Property added", u.properties > 0],
    ["Rooms and beds added", u.beds > 0],
    ["Tenants added", u.tenants > 0],
    ["Owner's WhatsApp number saved", !!o.phone],
    ["UPI ID set (tenants pay to it)", !isUpiMode(o.paymentMode) || !!o.upiId],
    ["Automatic reminders on", o.autoReminders && o.remindersTurnedOn],
  ];
  const nice: [string, boolean][] = [
    ["Business name set", !!o.businessName],
    ["House rules written", !!o.houseRules],
    ["A caretaker added", u.staff > 0],
    ["Language chosen", !!o.language],
  ];
  const used: [string, boolean][] = [
    ["Has signed in", !!o.lastLoginAt],
    ["Recorded a payment", u.payments > 0],
    ["Recorded an expense", u.expenses > 0],
    ["Sent a reminder", u.reminders > 0],
  ];
  const missing = must.filter(([, ok]) => !ok).map(([l]) => l);
  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/owners" className="text-sm text-brand-600 hover:underline">← Owners</Link>
        <h1 className="mt-1 text-xl font-bold text-brand-900">
          {o.businessName ?? o.name} <span className="font-mono text-sm font-normal text-muted">{ownerCode(o.ownerNo)}</span>{" "}
          {o.blockedAt && <Badge tone="red">paused</Badge>}
        </h1>
        <p className="text-sm text-muted">{o.name} · {o.phone ?? "no phone"}{o.email ? ` · ${o.email}` : ""} · signed up {day(o.createdAt)} · last sign-in {day(o.lastLoginAt)}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Numbers">
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            {([["Properties", u.properties], ["Beds", u.beds], ["Tenants", u.tenants], ["Caretakers", u.staff], ["Payments", u.payments], ["Rent, 30 days", rupees(u.paid30)], ["Expenses", u.expenses], ["Reminders sent", u.reminders]] as [string, string | number][]).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card title="Ready to hand over?">
          <p className={`mb-3 rounded-lg px-3 py-2 text-sm font-semibold ${missing.length ? "bg-marigold-100 text-marigold-700" : "bg-brand-50 text-brand-700"}`} data-testid="handover-status">
            {missing.length ? `Not yet: ${missing.length} of ${must.length} must-haves missing` : "Ready: every must-have is done"}
          </p>
          {([["Must have", must], ["Nice to have", nice], ["Seen in use", used]] as [string, [string, boolean][]][]).map(([head, list]) => (
            <div key={head} className="mb-3 last:mb-0">
              <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">{head}</p>
              <ul className="space-y-1.5 text-sm" data-testid={head === "Must have" ? "checks" : undefined}>
                {list.map(([label, done]) => (
                  <li key={label} className="flex items-center gap-2">
                    <span className={done ? "text-brand-700" : head === "Must have" ? "text-marigold-700" : "text-muted"} aria-hidden>{done ? "✓" : head === "Must have" ? "✗" : "○"}</span>
                    <span className={done ? "" : head === "Must have" ? "font-medium" : "text-muted"}>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-3 text-xs text-muted">Pays by {o.paymentMode.toLowerCase()} · confirmation {o.payConfirm.toLowerCase()} · language {o.language}{o.emailVerifiedAt ? " · email verified" : ""}</p>
        </Card>
        <Card title="Account">
          <div className="space-y-3">
            <ActionButton
              action={async () => {
                "use server";
                await setOwnerPaused(o.id, !o.blockedAt);
              }}
              label={o.blockedAt ? "Resume this account" : "Pause this account"}
              confirm={o.blockedAt ? "Let this owner and their caretakers sign in again?" : "Pause this account? The owner and caretakers are signed out and cannot sign in."}
              className={o.blockedAt ? "btn-primary btn-sm" : "btn-danger btn-sm"}
            />
            <div data-testid="upi-app-link">
              <ActionButton
                action={async () => {
                  "use server";
                  await setOwnerUpiAppLink(o.id, !o.upiAppLink);
                }}
                label={o.upiAppLink ? "Turn off the Pay in UPI app button" : "Turn on the Pay in UPI app button"}
                confirm={o.upiAppLink ? "Remove the Pay in UPI app button from this owner's tenants?" : "Show a Pay in UPI app button on this owner's tenants' pay page? It opens a UPI app with the amount filled in. Works only when the owner pays by UPI and has a UPI ID."}
                className={o.upiAppLink ? "btn-secondary btn-sm" : "btn-primary btn-sm"}
              />
              <p className="mt-1 text-xs text-muted">Now: {o.upiAppLink ? "on" : "off"}{!isUpiMode(o.paymentMode) || !o.upiId ? " (has no effect until the owner pays by UPI and saves a UPI ID)" : ""}. Tenants still upload the payment screenshot after paying.</p>
            </div>
            <ActionForm action={async () => { "use server"; return resetOwnerPassword(o.id); }} submitLabel="Give a new temporary password" submitClassName="btn-secondary btn-sm" confirm="Make a new temporary password for this owner? Their old password and sign-ins stop working.">
              <p className="text-xs text-muted">For an owner who lost their password and has no email to reset it.</p>
            </ActionForm>
          </div>
        </Card>
      </div>

      <Card title="Your notes (private)">
        <ActionForm action={saveOwnerAdmin.bind(null, o.id)} submitLabel="Save" cols="pairs">
          <label className="block">
            <span className="label">Stage</span>
            <select name="stage" className="input" defaultValue={o.adminStage ?? ""}>
              <option value="">not set</option>
              {STAGES.map((s) => <option key={s} value={s}>{s.toLowerCase()}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Onboarded by</span>
            <input name="onboardedBy" className="input" defaultValue={o.onboardedBy ?? ""} maxLength={80} placeholder="Who visited them" />
          </label>
          <label className="col-span-full block">
            <span className="label">Note</span>
            <textarea name="note" className="input min-h-24" defaultValue={o.adminNote ?? ""} maxLength={2000} placeholder="What they said, what they need, when to call back" />
          </label>
        </ActionForm>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title={`Properties (${properties.length})`}>
          {properties.length === 0 ? (
            <p className="text-sm text-muted">None yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {properties.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2">
                  <span>{p.name} <span className="font-mono text-xs text-muted">{propertyCode(p.propertyNo)}</span></span>
                  <span className="text-muted">{p.city ?? ""} · {p._count.rooms} rooms</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Caretaker accounts (${staff.length})`}>
          {staff.length === 0 ? (
            <p className="text-sm text-muted">None yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {staff.map((s) => (
                <li key={s.id} className="flex justify-between gap-3 py-2">
                  <span>{s.name} <span className="text-xs text-muted">{s.roles.toLowerCase().replaceAll(",", ", ")}</span>{!s.active && <Badge tone="amber">off</Badge>}</span>
                  <span className="text-muted">{s.phone} · {day(s.lastLoginAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {logs.length > 0 && (
        <Card title="What was done here">
          <ul className="space-y-1 text-sm text-muted">
            {logs.map((l) => <li key={l.id}>{day(l.at)} · {l.action}{l.detail ? ` · ${l.detail}` : ""}</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
