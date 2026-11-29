import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { submitJoin } from "@/app/actions/join";
import { IdProofInput } from "@/components/id-proof-input";
import { GenderField } from "@/components/gender-field";
import { JoinEmailField } from "@/components/join-email-field";
import { JoinForm } from "@/components/join-form";
import { ExistingStay, type StayRoom } from "@/components/existing-stay";
import { propertyReady } from "@/lib/property-ready";
import { toDateInput, today } from "@/lib/dates";
import { AgreementTerms } from "@/components/agreement-doc";
import { Card, Field } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { LANGS } from "@/lib/i18n";

// Reading an ID photo can take a few seconds.
export const maxDuration = 60;

export const metadata = { title: "Join this PG", robots: { index: false, follow: false } };

export default async function JoinPage({ params, searchParams }: { params: Promise<{ propertyId: string }>; searchParams: Promise<{ stay?: string }> }) {
  const { propertyId } = await params;
  // Two links, one page: the everyday link is for people who want to join; the other one (?stay=1) is for people who already live here.
  const stay = (await searchParams).stay === "1";
  const { t, lang } = await getT();
  const property = await db.property.findUnique({
    where: { id: propertyId },
    select: { name: true, address: true, city: true, advance: true, refundableDeposit: true, owner: { select: { name: true, businessName: true, houseRules: true, noticeDays: true } } },
  });
  if (!property) notFound();
  // The link for people who already live here only works once the PG is set up (rooms, beds, rent). Each bed is shown as taken when someone is recorded in it
  // or has already chosen it.
  let stayRooms: StayRoom[] = [];
  let ready = true;
  if (stay) {
    ready = (await propertyReady(propertyId)).ready;
    if (ready) {
      const [rooms, claims] = await Promise.all([
        db.room.findMany({ where: { propertyId }, select: { number: true, rent: true, advance: true, refundable: true, beds: { select: { id: true, label: true, tenants: { where: { status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true } } } } } }),
        db.joinRequest.findMany({ where: { propertyId, status: "PENDING", existing: true, bedId: { not: null } }, select: { bedId: true } }),
      ]);
      const claimed = new Set(claims.map((c) => c.bedId));
      stayRooms = rooms
        .map((r) => ({ number: r.number, rent: r.rent, advance: r.advance ?? property.advance, refundable: r.refundable ?? property.refundableDeposit, beds: r.beds.map((b) => ({ id: b.id, label: b.label, state: b.tenants.length > 0 || claimed.has(b.id) ? ("taken" as const) : ("free" as const) })) }))
        .sort((x, y) => x.number.localeCompare(y.number, undefined, { numeric: true }));
    }
  }
  const title = property.owner.businessName ?? property.name;
  return (
    <Card>
      <h1 className="text-lg font-semibold text-brand-900">{stay ? t("joinStayWelcome", { pg: title }) : t("joinTitle")}</h1>
      {!stay && <p className="font-medium">{title}</p>}
      <p className="text-sm text-muted">
        {[property.name !== title ? property.name : null, property.address, property.city].filter(Boolean).join(" · ")}
      </p>
      {stay && ready ? (
        <div className="mt-2 mb-4 space-y-3 rounded-lg bg-brand-50 px-3 py-3 text-sm text-brand-900" data-testid="stay-intro">
          <p className="font-semibold">{t("joinStayOpen", { pg: title })}</p>
          <div>
            <p className="font-bold">{t("joinStayNeedTitle")}</p>
            <ul className="mt-1 space-y-1">
              {(["joinStayNeed1", "joinStayNeed2", "joinStayNeed3"] as const).map((k) => (
                <li key={k} className="flex gap-2"><span aria-hidden className="font-bold text-brand-600">✓</span><span>{t(k)}</span></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-bold">{t("joinStayNextTitle")}</p>
            <ol className="mt-1 space-y-1">
              {(["joinStayNext1", "joinStayNext2", "joinStayNext3"] as const).map((k, i) => (
                <li key={k} className="flex gap-2"><span aria-hidden className="font-bold text-brand-600">{i + 1}.</span><span>{t(k)}</span></li>
              ))}
            </ol>
          </div>
          <p className="text-brand-700">🔒 {t("joinStayPrivate")}</p>
        </div>
      ) : (
        <p className="mt-2 mb-4 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{stay ? t("joinStaySub") : t("joinSub")}</p>
      )}
      {stay && !ready ? (
        <p className="rounded-lg bg-marigold-100 px-3 py-3 text-base font-semibold text-marigold-700" data-testid="stay-not-ready">{t("joinNotReady")}</p>
      ) : (
      <JoinForm
        action={submitJoin.bind(null, propertyId, stay)}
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
        {stay && <ExistingStay rooms={stayRooms} today={toDateInput(today())} pgName={property.name} />}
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
        <JoinEmailField propertyId={propertyId} />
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
        {stay && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm font-semibold text-marigold-700" data-testid="stay-remind">{t("joinStayRemind")}</p>}
        {/* Honeypot: hidden from people, tempting to bots. */}
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      </JoinForm>
      )}
    </Card>
  );
}
