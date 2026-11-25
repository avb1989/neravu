import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { submitJoin } from "@/app/actions/join";
import { IdProofInput } from "@/components/id-proof-input";
import { GenderField } from "@/components/gender-field";
import { JoinForm } from "@/components/join-form";
import { ExistingStay } from "@/components/existing-stay";
import { toDateInput, today } from "@/lib/dates";
import { AgreementTerms } from "@/components/agreement-doc";
import { Card, Field } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { LANGS } from "@/lib/i18n";

// Reading an ID photo can take a few seconds.
export const maxDuration = 60;

export const metadata = { title: "Join this PG", robots: { index: false, follow: false } };

export default async function JoinPage({ params }: { params: Promise<{ propertyId: string }> }) {
  const { propertyId } = await params;
  const { t, lang } = await getT();
  const property = await db.property.findUnique({
    where: { id: propertyId },
    select: { name: true, address: true, city: true, owner: { select: { name: true, businessName: true, houseRules: true, noticeDays: true } } },
  });
  if (!property) notFound();
  // The beds nobody is recorded in yet: where someone who already lives here says they stay.
  const free = await db.bed.findMany({
    where: { room: { propertyId }, tenants: { none: { status: { in: ["ACTIVE", "NOTICE"] } } } },
    select: { id: true, label: true, room: { select: { number: true } } },
  });
  const freeBeds = free
    .map((b) => ({ id: b.id, room: b.room.number, label: b.label }))
    .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }) || a.label.localeCompare(b.label));
  const title = property.owner.businessName ?? property.name;
  return (
    <Card>
      <h1 className="text-lg font-semibold text-brand-900">{t("joinTitle")}</h1>
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted">
        {[property.name !== title ? property.name : null, property.address, property.city].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-2 mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{t("joinSub")}</p>
      <JoinForm
        action={submitJoin.bind(null, propertyId)}
        submitLabel={t("joinSend")}
        agreement={
          <AgreementTerms
            lang={lang}
            ownerName={property.owner.name}
            business={title}
            place={[property.name, property.address, property.city].filter(Boolean).join(", ")}
            noticeDays={property.owner.noticeDays}
            houseRules={property.owner.houseRules}
          />
        }
      >
        <ExistingStay beds={freeBeds} today={toDateInput(today())} />
        <Field label={t("fullName")}>
          <input name="name" className="input" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label={t("mobile")}>
          <input name="phone" type="tel" inputMode="numeric" className="input" required maxLength={20} autoComplete="tel" placeholder="98xxxxxxxx" />
        </Field>
        {/* Not a <label>: the box holds its own buttons. The number is read from the photo, never typed. */}
        <GenderField label={t("gender")} options={[{ value: "MALE", label: t("genderMale") }, { value: "FEMALE", label: t("genderFemale") }]} required />
        <div>
          <span className="label">{t("idPhotoLabel")}</span>
          <IdProofInput propertyId={propertyId} />
        </div>
        <Field label={t("occupation")}>
          <input name="occupation" className="input" maxLength={80} />
        </Field>
        <Field label={t("email")}>
          <input name="email" type="email" className="input" maxLength={120} autoComplete="email" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("emergencyName")}>
            <input name="emergencyName" className="input" maxLength={80} />
          </Field>
          <Field label={t("emergencyPhone")}>
            <input name="emergencyPhone" type="tel" inputMode="numeric" className="input" maxLength={20} />
          </Field>
        </div>
        <Field label={t("permanentAddress")}>
          <input name="permanentAddress" className="input" maxLength={300} autoComplete="street-address" />
        </Field>
        <Field label={t("tenantLanguage")}>
          <select name="language" className="input" defaultValue={lang}>
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name="confirm" value="yes" className="mt-1 h-5 w-5" required />
          <span>{t("joinConfirm")}</span>
        </label>
        {/* Honeypot: hidden from people, tempting to bots. */}
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      </JoinForm>
    </Card>
  );
}
