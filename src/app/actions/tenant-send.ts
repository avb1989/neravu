"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { summarizeLedger } from "@/lib/billing";
import { today } from "@/lib/dates";
import { rupees } from "@/lib/format";
import { asLang, makeT } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { emailEnabled } from "@/lib/email";
import { ladder, ownerSelect, rentAlert } from "@/lib/auto-reminders";
import { billMessage } from "@/lib/monthly-bill";
import { notifyTenant, pushConfigured } from "@/lib/notify";
import { payLinksOn } from "@/lib/pay-mode";
import { payTokens } from "@/lib/paylink";
import { appOrigin } from "@/lib/url";
import { syncRentCharges } from "@/lib/ledger";
import { settle } from "@/lib/settlement";
import { sendWelcome } from "@/lib/welcome";
import { tooMany } from "@/lib/throttle";
import { inFlow } from "@/lib/wa-flow-context";

/**
 * The Remind, Send bill, Send welcome and Send move-out buttons in the portal. Each one goes to the tenant as an alert on their phone (if on),
 * by email (if they gave one) and in My PG. Nothing goes on WhatsApp. Owner or caretaker.
 */
export type TenantSendResult = { ok?: string; error?: string };

async function channelsOn() {
  return emailEnabled() || (await pushConfigured());
}

/** Say who the message reached, in words the owner can act on. */
async function said(name: string, r: { pushed: number; mailed: boolean } | null): Promise<TenantSendResult> {
  const { t } = await getT();
  const n = name.split(" ")[0];
  if (!r) return { error: t("tsNothing", { name: n }) };
  if (r.mailed && r.pushed > 0) return { ok: t("tsBoth", { name: n }) };
  if (r.mailed) return { ok: t("tsEmail", { name: n }) };
  if (r.pushed > 0) return { ok: t("tsAlert", { name: n }) };
  return { ok: t("tsMyPg", { name: n }) };
}

/** Send a rent reminder to one tenant now, and note it so the reminder ladder and the lists know. */
export async function remindTenantNow(tenantId: string): Promise<TenantSendResult> {
  return inFlow("rent-reminder", async () => {
    const { owner } = await requireActor();
    const { t } = await getT();
    if (!(await channelsOn())) return { error: t("waErrNotConnected") };
    if (await tooMany(`remind-now:${owner.id}`, 60, 60 * 60 * 1000)) return { error: t("tryAgainLater") };
    const row = await db.owner.findUnique({ where: { id: owner.id }, select: ownerSelect });
    const tn = await db.tenant.findFirst({
      where: { id: tenantId, ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, name: true, language: true, property: { select: { upiId: true } }, charges: { select: { amount: true, dueDate: true } }, payments: { select: { amount: true } } },
    });
    if (!row || !tn) return { error: t("tsNothing", { name: "-" }) };
    await syncRentCharges(owner.id, tn.id);
    const s = summarizeLedger(tn.charges, tn.payments, today());
    if (s.outstanding <= 0) return { error: t("tsNothing", { name: tn.name.split(" ")[0] }) };
    const token = payLinksOn(row, tn.property) ? (await payTokens(owner.id, [tn.id])).get(tn.id) : undefined;
    const origin = token ? await appOrigin() : "";
    const days = s.oldestUnpaid ? Math.max(0, Math.floor((today().getTime() - s.oldestUnpaid.getTime()) / 86_400_000)) : 0;
    const r = await rentAlert(row, tn, { kind: "OVERDUE", amount: s.outstanding, daysLate: days }, token ? `${origin}/pay/${token}#pay` : undefined, tn.property.upiId);
    await db.reminderLog.create({ data: { ownerId: owner.id, tenantId: tn.id, kind: "OVERDUE", status: r.mailed || r.pushed > 0 ? "SENT" : "FAILED", amount: s.outstanding, detail: "one-tap" } });
    await db.tenant.update({ where: { id: tn.id }, data: { lastRemindedAt: new Date() } });
    revalidatePath("/", "layout");
    return said(tn.name, r);
  });
}

/** Send one message with everything owed this month (rent, electricity, charges), the total and the tenant's link. */
export async function sendBillNow(tenantId: string): Promise<TenantSendResult> {
  return inFlow("rent-reminder", async () => {
    const { owner } = await requireActor();
    const { t } = await getT();
    if (!(await channelsOn())) return { error: t("waErrNotConnected") };
    const m = await billMessage(owner.id, tenantId, asLang(owner.language));
    const tn = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id }, select: { name: true } });
    if (!m || !tn) return { error: t("tsNothing", { name: tn?.name.split(" ")[0] ?? "-" }) };
    const body = m.text.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
    const r = await notifyTenant({ ownerId: owner.id, tenantId, flow: "rent-reminder", lang: m.lang, body, emailLead: m.text });
    await db.reminderLog.create({ data: { ownerId: owner.id, tenantId, kind: "BILL", status: r.mailed || r.pushed > 0 ? "SENT" : "FAILED", amount: m.amount, detail: "one-tap" } });
    revalidatePath("/", "layout");
    return said(tn.name, r);
  });
}

/** Send the welcome (with the My PG link and the manager's number) to one tenant again. */
export async function sendWelcomeNow(tenantId: string): Promise<TenantSendResult> {
  const { owner } = await requireActor();
  const { t } = await getT();
  if (!(await channelsOn())) return { error: t("waErrNotConnected") };
  const tn = await db.tenant.findFirst({ where: { id: tenantId, ownerId: owner.id }, select: { name: true } });
  if (!tn) return { error: t("tsNothing", { name: "-" }) };
  return said(tn.name, await sendWelcome(owner.id, tenantId));
}

/** Send the move-out account (deposit, what is still owed, what comes back) to the tenant. */
export async function sendSettlementNow(tenantId: string): Promise<TenantSendResult> {
  return inFlow("moveout-reminder", async () => {
    const { owner } = await requireActor();
    const { t } = await getT();
    if (!(await channelsOn())) return { error: t("waErrNotConnected") };
    await syncRentCharges(owner.id, tenantId);
    const tn = await db.tenant.findFirst({
      where: { id: tenantId, ownerId: owner.id },
      select: { name: true, language: true, deposit: true, property: { select: { name: true } }, charges: true, payments: { select: { amount: true } } },
    });
    if (!tn) return { error: t("tsNothing", { name: "-" }) };
    const ledger = summarizeLedger(tn.charges, tn.payments, today());
    const refunded = tn.payments.reduce((n, p) => n + Math.max(0, -p.amount), 0);
    const s = settle({ deposit: tn.deposit, outstanding: ledger.outstanding, advance: ledger.advance, refunded });
    const lang = asLang(tn.language ?? owner.language);
    const tt = makeT(lang);
    const text = tt("setWaText", {
      pg: owner.businessName ?? tn.property.name,
      name: tn.name.split(" ")[0],
      dep: rupees(s.deposit),
      dues: rupees(s.dues),
      result: s.refund > 0 ? tt("setWaRefund", { amt: rupees(s.refund) }) : s.owes > 0 ? tt("setWaOwes", { amt: rupees(s.owes) }) : tt("setWaSettled"),
    });
    const r = await notifyTenant({ ownerId: owner.id, tenantId, flow: "moveout-reminder", lang, body: text });
    return said(tn.name, r);
  });
}
