import "server-only";
import { db } from "./db";
import { nextDueDate } from "./billing";
import { isQuietHours, today } from "./dates";
import { rupees } from "./format";
import { asLang, makeT } from "./i18n";
import { emailEnabled } from "./email";
import { notifyTenant, pushConfigured } from "./notify";
import { syncRentCharges, tenantBalances } from "./ledger";
import { payLinksOn } from "./pay-mode";
import { payTokens } from "./paylink";
import { needsCall, planReminders, type PlanItem, type PlanLog, type PlanTenant, type ReminderKind } from "./reminder-plan";
import { appOrigin } from "./url";
import { inFlow } from "./wa-flow-context";

const MAX_PER_OWNER = 200;

type OwnerRow = {
  id: string;
  name: string;
  phone: string | null;
  businessName: string | null;
  language: string;
  paymentMode: string;
  upiId: string | null;
  razorpayEnabled: boolean;
  remindBefore: number;
  remindOverdueEvery: number;
};

export const ownerSelect = {
  id: true,
  name: true,
  phone: true,
  businessName: true,
  language: true,
  paymentMode: true,
  upiId: true,
  razorpayEnabled: true,
  remindBefore: true,
  remindOverdueEvery: true,
} as const;

/** Who would get a reminder today, with names for display. Read-only. */
export async function buildPlan(owner: OwnerRow, asOf = today()) {
  return (await ladder(owner, asOf)).items;
}

/** Today's reminders, plus the people who have had every reminder and should get a call. Read-only. */
export async function ladder(owner: OwnerRow, asOf = today()) {
  await syncRentCharges(owner.id);
  const [tenants, balances, logs] = await Promise.all([
    db.tenant.findMany({
      where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, propertyId: true, name: true, phone: true, status: true, monthlyRent: true, moveInDate: true, moveOutDate: true, rentDueDay: true, payClaimedAt: true, remindersPausedUntil: true, language: true },
    }),
    tenantBalances(owner.id),
    db.reminderLog.findMany({
      where: { ownerId: owner.id, status: "SENT", kind: { in: ["DUE_SOON", "OVERDUE"] }, sentAt: { gte: new Date(asOf.getTime() - 120 * 86400_000) } },
      select: { tenantId: true, kind: true, sentAt: true },
    }),
  ]);
  const planTenants: PlanTenant[] = tenants.map((t) => {
    const b = balances.get(t.id);
    const next = nextDueDate({ moveIn: t.moveInDate, dueDay: t.rentDueDay, asOf });
    return {
      id: t.id,
      phone: t.phone,
      status: t.status as "ACTIVE" | "NOTICE",
      monthlyRent: t.monthlyRent,
      outstanding: b?.outstanding ?? 0,
      oldestUnpaid: b?.oldestUnpaid ?? null,
      nextDue: !t.moveOutDate || next < t.moveOutDate ? next : null,
      payClaimedAt: t.payClaimedAt,
      pausedUntil: t.remindersPausedUntil,
    };
  });
  const planLogs: PlanLog[] = logs.filter((l) => l.tenantId).map((l) => ({ tenantId: l.tenantId!, kind: l.kind as ReminderKind, sentAt: l.sentAt }));
  const items = planReminders(planTenants, planLogs, { before: owner.remindBefore, overdueEvery: owner.remindOverdueEvery }, asOf);
  const byId = new Map(tenants.map((t) => [t.id, t]));
  const calls = planTenants
    .filter((p) => needsCall(p, planLogs) && !(p.pausedUntil && p.pausedUntil > asOf))
    .map((p) => ({ tenant: byId.get(p.id)!, amount: p.outstanding }));
  return { items: items.map((i) => ({ ...i, tenant: byId.get(i.tenantId)! })), calls };
}

/** One rent reminder to one tenant, in their language: an alert on their phone, in My PG, and by email. Used by the daily job and by the Remind buttons. */
export async function rentAlert(owner: OwnerRow, t: { id: string; language: string | null }, item: { kind: "DUE_SOON" | "OVERDUE"; amount: number; daysLate: number }, url?: string, payUpi?: string | null) {
  const lang = asLang(t.language ?? owner.language);
  const tr = makeT(lang);
  const pg = owner.businessName ?? owner.name;
  return notifyTenant({
    ownerId: owner.id,
    tenantId: t.id,
    flow: "rent-reminder",
    lang,
    body: tr(item.kind === "DUE_SOON" ? "ntRentSoon" : "ntRentLate", { amt: rupees(item.amount), pg }),
    url,
    emailLead: tr(item.kind === "DUE_SOON" ? "ntRentSoonMail" : "ntRentLateMail", { amt: rupees(item.amount), pg }),
    facts: [[tr("efAmount"), rupees(item.amount)], ...(item.kind === "OVERDUE" ? ([[tr("efDaysLate"), String(item.daysLate)]] as [string, string][]) : []), [tr("efPayTo"), owner.paymentMode === "UPI" ? (payUpi ?? owner.upiId ?? "") : ""], [tr("efManager"), owner.phone ?? ""]],
  });
}

export type RunSummary = { planned: number; sent: number; failed: number; stopped?: string };

/** Send today's reminders for one owner and log every attempt: an alert on the tenant's phone, in My PG, and by email. Nothing goes on WhatsApp to tenants. */
export async function runForOwner(owner: OwnerRow): Promise<RunSummary> {
  return inFlow("rent-reminder", async () => {
  if (!emailEnabled() && !(await pushConfigured())) return { planned: 0, sent: 0, failed: 0, stopped: "Email and phone alerts are not set up" };
  // Never message people at night, whoever starts the run.
  if (isQuietHours()) return { planned: 0, sent: 0, failed: 0, stopped: "Quiet hours (9 pm - 8 am)" };
  const plan = (await buildPlan(owner)).slice(0, MAX_PER_OWNER);
  // A property can have its own UPI ID: its tenants are paid to that one, and a property with none of its own falls back to the owner's.
  const props = new Map((await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, upiId: true } })).map((p) => [p.id, p]));
  const tokens = await payTokens(owner.id, plan.filter((p) => payLinksOn(owner, props.get(p.tenant.propertyId))).map((p) => p.tenantId));
  const origin = tokens.size ? await appOrigin() : "";
  let sent = 0;
  let failed = 0;
  for (const item of plan) {
    const t = item.tenant;
    const token = tokens.get(t.id);
    const alert = await rentAlert(owner, t, item, token ? `${origin}/pay/${token}#pay` : undefined, props.get(t.propertyId)?.upiId);
    const reached = alert.pushed > 0 || alert.mailed;
    await db.reminderLog.create({
      data: { ownerId: owner.id, tenantId: t.id, kind: item.kind, status: reached ? "SENT" : "FAILED", amount: item.amount, detail: reached ? null : "Not reached: no email on file and alerts are off (it is in My PG)" },
    });
    if (reached) {
      sent += 1;
      await db.tenant.update({ where: { id: t.id }, data: { lastRemindedAt: new Date() } });
    } else {
      failed += 1;
    }
  }
  return { planned: plan.length, sent, failed };
  });
}

export type { PlanItem };
