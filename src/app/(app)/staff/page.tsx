import { db } from "@/lib/db";
import { requireCapActor } from "@/lib/auth";
import { STAFF_ROLES, parseRoles } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { LANGS } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { addStaff, confirmCashHandover, updateStaff } from "@/app/actions/staff";
import { cashWithStaff } from "@/lib/cash";
import { rupees } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { StaffControls } from "@/components/staff-controls";
import { Badge, Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const actor = await requireCapActor("staff.manage");
  const owner = actor.owner;
  const isOwner = actor.role === "OWNER";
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
                    {isOwner && (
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
                    )}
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
            {isOwner && (
              <Field label={t("staffRolesLabel")} hint={t("staffRolesHint")}>
                <div className="space-y-1.5">
                  {STAFF_ROLES.map((r) => (
                    <label key={r} className="flex items-start gap-2 text-sm">
                      <input type="checkbox" name="roles" value={r} defaultChecked={r === "CARETAKER"} className="mt-1" />
                      <span><span className="font-semibold">{t(`role_${r}` as MsgKey)}</span> <span className="text-muted">{t(`roleHint_${r}` as MsgKey)}</span></span>
                    </label>
                  ))}
                </div>
              </Field>
            )}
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
                    <dl className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("staffName")}</dt>
                        <dd className="font-medium text-brand-900">{s.name}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("status")}</dt>
                        <dd><Badge tone={s.active ? "green" : "gray"}>{s.active ? t("staffActive") : t("staffOffBadge")}</Badge></dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("staffCalling")}</dt>
                        <dd>{s.phone}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("staffWaNumber")}</dt>
                        <dd>{s.whatsappPhone || s.phone}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("staffLangLabel")}</dt>
                        <dd>{LANGS.find((l) => l.code === s.language)?.label ?? "English"}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("staffRolesLabel")}</dt>
                        <dd className="flex flex-wrap gap-1">{parseRoles(s.roles).map((r) => <Badge key={r} tone={r === "CARETAKER" ? "gray" : "amber"}>{t(`role_${r}` as MsgKey)}</Badge>)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("colLastSignIn")}</dt>
                        <dd>{s.lastLoginAt ? fmtDate(s.lastLoginAt, lang) : t("staffNever")}</dd>
                      </div>
                    </dl>
                    {s.active && <p className="mt-1 text-xs text-muted">{t("staffSwitchOffNote")}</p>}
                  </div>
                  {(isOwner || parseRoles(s.roles).every((r) => r === "CARETAKER")) && (
                    <div className="space-y-3">
                      <SheetButton label={t("staffEditBtn")} title={t("staffEditTitle", { name: s.name })} className="btn-secondary btn-sm" testid={`staff-edit-${s.id}`}>
                        <ActionForm action={updateStaff.bind(null, s.id)} submitLabel={t("save")} cols>
                          <Field label={t("staffName")}>
                            <input className="input" name="name" required maxLength={80} defaultValue={s.name} />
                          </Field>
                          <Field label={t("staffCalling")}>
                            <input className="input" name="phone" type="tel" required inputMode="tel" defaultValue={s.phone} />
                          </Field>
                          <Field label={t("staffWaNumber")} hint={t("staffWaHint")}>
                            <input className="input" name="whatsappPhone" type="tel" inputMode="tel" defaultValue={s.whatsappPhone ?? ""} placeholder={t("mtWaPhonePh")} />
                          </Field>
                          <Field label={t("staffLangLabel")}>
                            <select className="input" name="language" defaultValue={s.language}>
                              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                            </select>
                          </Field>
                          <p className="col-span-full text-xs text-muted">{t("staffEditNote")}</p>
                        </ActionForm>
                      </SheetButton>
                      <StaffControls id={s.id} active={s.active} roles={parseRoles(s.roles)} isOwner={isOwner} />
                    </div>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </>
  );
}
