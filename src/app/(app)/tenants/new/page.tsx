import Link from "next/link";
import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";
import { vacantBeds } from "@/lib/beds";
import { toDateInput, today } from "@/lib/dates";
import { ID_TYPES, PAYMENT_METHODS, methodText } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { LANGS } from "@/lib/i18n";
import { IdProofInput } from "@/components/id-proof-input";
import { GenderField } from "@/components/gender-field";
import { ActionForm } from "@/components/action-form";
import { BedBoard } from "@/components/bed-board";
import { pickRooms } from "@/lib/rooms";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { createTenant } from "@/app/actions/tenants";

// Reading an ID photo can take a few seconds.
export const maxDuration = 60;

export const metadata = { title: "Add tenant" };

export default async function NewTenantPage({
  searchParams,
}: {
  searchParams: Promise<{ bed?: string; property?: string; join?: string; lead?: string }>;
}) {
  const { bed, property, join, lead } = await searchParams;
  const owner = await requireCap("tenants.manage");
  const { t, lang } = await getT();
  const [beds, rooms] = await Promise.all([vacantBeds(owner.id), pickRooms(owner.id)]);
  const jr = join ? await db.joinRequest.findFirst({ where: { id: join, ownerId: owner.id, status: "PENDING" } }) : null;
  const ld = !jr && lead ? await db.lead.findFirst({ where: { id: lead, ownerId: owner.id } }) : null;
  const pre = jr ?? (ld ? { name: ld.name, phone: ld.phone, propertyId: ld.propertyId } : null);
  const defaultBed = bed ?? beds.find((b) => b.propertyId === (property ?? pre?.propertyId))?.id;

  return (
    <>
      <PageHeader
        back={{ href: "/tenants", label: t("tenantsTitle") }}
        title={t("addATenant")}
        subtitle={t("onboardSub")}
      />
      {beds.length === 0 ? (
        <EmptyState
          title={t("noVacantTitle")}
          body={t("noVacantBody")}
          action={
            <Link href="/properties" className="btn-primary">
              {t("goToProperties")}
            </Link>
          }
        />
      ) : (
        <ActionForm action={createTenant} submitLabel={t("addTenant")} className="space-y-6">
          {jr && <input type="hidden" name="joinId" value={jr.id} />}
          {ld && <input type="hidden" name="leadId" value={ld.id} />}
          {jr && (
            <p className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-700">{t("joinPrefilled", { name: jr.name })}</p>
          )}
          <Card title={t("tenantDetails")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("fullName")}>
                <input className="input" name="name" defaultValue={pre?.name} required />
              </Field>
              <Field label={t("mobile")}>
                <input className="input" name="phone" type="tel" defaultValue={pre?.phone} placeholder="98xxxxxxxx" required />
              </Field>
              <Field label={t("email")}>
                <input className="input" name="email" type="email" defaultValue={jr?.email ?? ""} />
              </Field>
              <GenderField label={t("gender")} options={[{ value: "MALE", label: t("genderMale") }, { value: "FEMALE", label: t("genderFemale") }, { value: "OTHER", label: t("genderOther") }]} defaultValue={jr?.gender} required />
              <Field label={t("occupation")}>
                <input className="input" name="occupation" defaultValue={jr?.occupation ?? ""} />
              </Field>
              <div className="sm:col-span-2">
                <span className="label">{t("idPhotoLabel")}</span>
                <IdProofInput
                  current={jr ? { photoUrl: jr.idPhotoMime ? `/tenants/joining/${jr.id}/id-photo` : null, type: jr.idType, number: jr.idNumber, pdf: jr.idPhotoMime === "application/pdf" } : undefined}
                />
              </div>
              <Field label={t("emergencyName")}>
                <input className="input" name="emergencyName" defaultValue={jr?.emergencyName ?? ""} />
              </Field>
              <Field label={t("emergencyPhone")}>
                <input className="input" name="emergencyPhone" type="tel" defaultValue={jr?.emergencyPhone ?? ""} />
              </Field>
              <Field label={t("permanentAddress")} className="sm:col-span-2">
                <input className="input" name="permanentAddress" defaultValue={jr?.permanentAddress ?? ""} maxLength={300} />
              </Field>
              <Field label={t("tenantLanguage")} hint={t("tenantLanguageHint")}>
                <select className="input" name="language" defaultValue={jr?.language ?? lang}>
                  {LANGS.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>
          <Card title={t("stayAndRent")}>
            <div className="space-y-4">
              <BedBoard rooms={rooms} defaultBed={defaultBed} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t("moveInDate")}>
                  <input
                    className="input"
                    type="date"
                    name="moveInDate"
                    defaultValue={toDateInput(today())}
                    required
                  />
                </Field>
                <Field label={t("rentDueDayShort")} hint={t("rentDueDayHint")}>
                  <input className="input" name="rentDueDay" inputMode="numeric" placeholder={t("phDueDay")} />
                </Field>
                <Field label={t("depositRs")}>
                  <input className="input" name="deposit" inputMode="numeric" placeholder="0" />
                </Field>
              </div>
              <div className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-2">
                <Field
                  label={t("collectedToday")}
                  hint={t("collectedTodayHint")}
                >
                  <input className="input" name="paidNow" inputMode="numeric" placeholder="0" />
                </Field>
                <Field label={t("paidVia")}>
                  <select className="input" name="method" defaultValue="UPI">
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {methodText(t, m)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t("notes")}>
                <textarea className="input" name="notes" rows={2} />
              </Field>
            </div>
          </Card>
        </ActionForm>
      )}
    </>
  );
}
