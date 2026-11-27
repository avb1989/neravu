import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { buildPlan, ownerSelect } from "@/lib/auto-reminders";
import { fmtDate, rupees } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { whatsappConfigured } from "@/lib/whatsapp";
import { emailEnabled } from "@/lib/email";
import { pushConfigured } from "@/lib/notify";
import { saveAutoReminders } from "@/app/actions/auto-reminders";
import { ActionForm } from "@/components/action-form";
import { AutoReminderButtons } from "@/components/auto-reminder-buttons";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { WaCheck } from "@/components/wa-check";
import { WA_FLOWS } from "@/lib/wa-flows";
import { WhatsAppIcon } from "@/components/icons";

export const metadata = { title: "Automatic reminders" };

export default async function AutoRemindersPage() {
  const owner = await requireCap("messaging.manage");
  const { t, lang } = await getT();
  const waConnected = whatsappConfigured();
  const connected = emailEnabled() || (await pushConfigured());
  const row = await db.owner.findUnique({ where: { id: owner.id }, select: ownerSelect });
  const [plan, logs] = await Promise.all([
    row ? buildPlan(row) : [],
    db.reminderLog.findMany({
      where: { ownerId: owner.id },
      include: { tenant: { select: { name: true } } },
      orderBy: { sentAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <>
      <PageHeader title={t("autoTitle")} subtitle={t("autoSub")} back={{ href: "/reminders", label: t("navReminders") }} />
      <div className="mb-6">
        <Card title="WhatsApp check">
          <WaCheck />
        </Card>
      </div>
      <Card title={t("waAutoTitle")} className="mb-6">
        <p className="mb-3 text-sm text-muted">{t("waAutoSub")}</p>
        <ul className="space-y-2 text-sm" data-testid="wa-auto-list">
          {WA_FLOWS.filter((f) => f.group === "leads").map((f) => (
            <li key={f.id} className="flex items-start gap-2">
              <WhatsAppIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#128c7e]" />
              <span><b>{f.title}</b>: {f.when} {f.who}</span>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <p className={`mb-4 rounded-lg px-3 py-2 text-sm ${connected ? "bg-brand-50 text-brand-700" : "bg-marigold-100 text-marigold-700"}`}>
              {connected ? `✓ ${t("autoConnected")}` : t("autoNotConnected")}
            </p>
            <ActionForm action={saveAutoReminders} submitLabel={t("save")}>
              <label className="flex items-center gap-3 text-sm font-semibold text-brand-900">
                <input type="checkbox" name="enabled" defaultChecked={owner.autoReminders} disabled={!connected && !owner.autoReminders} className="h-5 w-5" />
                {t("autoOn")}
              </label>
              <label className="flex items-center gap-3 text-sm font-semibold text-brand-900">
                <input type="checkbox" name="receipts" defaultChecked={owner.autoReceipts} className="h-5 w-5" />
                {t("autoReceiptsLabel")}
              </label>
              <Field label={t("autoBefore")}>
                <select className="input" name="before" defaultValue={owner.remindBefore}>
                  {[0, 1, 2, 3, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? t("autoOff") : n === 1 ? t("autoDayBefore") : t("autoDaysBefore", { n })}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("autoEvery")}>
                <select className="input" name="every" defaultValue={owner.remindOverdueEvery}>
                  {[0, 2, 3, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? t("autoOff") : t("autoEveryN", { n })}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="text-xs text-muted">{t("autoNote")}</p>
            </ActionForm>
          </Card>
          <Card title={t("autoTodayTitle")}>
            {plan.length === 0 ? (
              <p className="text-sm text-muted">{t("autoTodayNone")}</p>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {plan.map((p) => (
                  <li key={p.tenantId} className="py-2">
                    <p className="font-medium">{p.tenant.name}</p>
                    <p className="text-xs text-muted">
                      {p.kind === "DUE_SOON" ? t("autoRowDue", { amt: rupees(p.amount) }) : t("autoRowLate", { amt: rupees(p.amount), n: p.daysLate })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <AutoReminderButtons planned={plan.length} connected={connected} waConnected={waConnected} />
            </div>
          </Card>
        </div>
        <Card title={t("autoLogTitle")} padded={false}>
          {logs.length === 0 ? (
            <div className="p-5">
              <EmptyState title={t("autoLogEmpty")} />
            </div>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {logs.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-3 px-5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{l.tenant?.name ?? (l.kind === "LEAD" ? (l.detail ?? "").split(":")[0] : t("logTest"))}</p>
                    <p className="text-xs text-muted">
                      {fmtDate(l.sentAt, lang)} · {l.kind === "TEST" ? t("logTest") : l.kind === "ANNOUNCEMENT" ? t("logAnnouncement") : l.kind === "WELCOME" ? t("logWelcome") : l.kind === "UPDATE" ? t("logUpdate") : l.kind === "LEAD" ? t("logLead") : l.kind === "DUE_SOON" ? t("autoBefore") : t("autoEvery")}
                      {l.amount ? ` · ${rupees(l.amount)}` : ""}
                    </p>
                    {l.detail && <p className="text-xs text-red-700">{l.detail}</p>}
                  </div>
                  <Badge tone={l.status === "SENT" ? "green" : "red"}>{l.status === "SENT" ? t("logSent") : t("logFailed")}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
