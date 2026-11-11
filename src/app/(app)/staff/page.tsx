import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { LANGS } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { addStaff, confirmCashHandover } from "@/app/actions/staff";
import { cashWithStaff } from "@/lib/cash";
import { rupees } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { StaffControls } from "@/components/staff-controls";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const owner = await requireOwner();
  const { t, lang } = await getT();
  const [people, cash] = await Promise.all([
    db.staff.findMany({ where: { ownerId: owner.id }, orderBy: { createdAt: "asc" } }),
    cashWithStaff(owner.id),
  ]);
  const seenAt = new Date().toISOString();
  return (
    <>
      <PageHeader title={t("mtStaff")} subtitle={t("staffSub")} />
      <p className="mb-6 max-w-3xl rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-700">{t("staffCan")}</p>
      <div className="space-y-4">
        {people.length > 0 && (
          <Card title={t("cashTitle")} padded={false}>
            {cash.length === 0 ? (
              <p className="px-4 py-4 text-sm text-muted sm:px-5">{t("cashNone")}</p>
            ) : (
              <ul className="divide-y divide-line">
                {cash.map((c) => (
                  <li key={c.staffId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
                    <p className="text-base font-semibold text-brand-900">{t("cashWith", { name: c.name, amt: rupees(c.amount), n: c.count })}</p>
                    <ActionForm
                      action={async () => {
                        "use server";
                        await confirmCashHandover(c.staffId, seenAt);
                        return undefined;
                      }}
                      submitLabel={t("cashReceivedBtn", { amt: rupees(c.amount) })}
                      className="inline"
                      confirm={t("cashReceivedConfirm", { amt: rupees(c.amount), name: c.name })}
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
        <div>
          <SheetButton label={"+ " + t("staffAddTitle")} title={t("staffAddTitle")} className="btn-primary">
          <ActionForm action={addStaff} submitLabel={t("staffAddBtn")} cols resetOnSuccess>
            <Field label={t("staffName")}>
              <input className="input" name="name" required maxLength={80} />
            </Field>
            <Field label={t("staffCalling")}>
              <input className="input" name="phone" type="tel" required inputMode="tel" placeholder={t("staffCallingPh")} />
            </Field>
            <Field label={t("staffWaNumber")} hint={t("staffWaHint")}>
              <input className="input" name="whatsappPhone" type="tel" inputMode="tel" placeholder={t("mtWaPhonePh")} />
            </Field>
            <Field label={t("staffLangLabel")}>
              <select className="input" name="language" defaultValue="en">
                {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </Field>
            <Field label={t("staffPassword")} hint={t("staffPasswordHint")}>
              <input className="input" name="password" type="text" required minLength={6} autoComplete="off" />
            </Field>
          </ActionForm>
        </SheetButton>
          </div>
        <div className="space-y-3">
          {people.length === 0 ? (
            <EmptyState title={t("staffNone")} />
          ) : (
            people.map((s) => (
              <Card key={s.id}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-medium">
                      {s.name} <Badge tone={s.active ? "green" : "gray"}>{s.active ? t("staffActive") : t("staffOffBadge")}</Badge>
                    </p>
                    <p className="text-sm text-muted">{t("staffCallingLine", { phone: s.phone })}</p>
                    <p className="text-sm text-muted">{t("staffWaLine", { phone: s.whatsappPhone || s.phone })}</p>
                    <p className="text-xs text-muted">{t("staffLangLine", { lang: LANGS.find((l) => l.code === s.language)?.label ?? "English" })}</p>
                    <p className="text-xs text-muted">{s.lastLoginAt ? t("staffLast", { date: fmtDate(s.lastLoginAt, lang) }) : t("staffNever")}</p>
                    {s.active && <p className="mt-1 text-xs text-muted">{t("staffSwitchOffNote")}</p>}
                  </div>
                  <StaffControls id={s.id} active={s.active} />
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </>
  );
}
