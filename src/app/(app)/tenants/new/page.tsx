import Link from "next/link";
import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";
import { vacantBeds } from "@/lib/beds";
import { toDateInput, today } from "@/lib/dates";
import {
  ID_TYPES,
  PAYMENT_METHODS,
  fmtDate,
  methodText,
  rupees,
} from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { LANGS } from "@/lib/i18n";
import { IdProofInput } from "@/components/id-proof-input";
import { GenderField } from "@/components/gender-field";
import { ActionForm } from "@/components/action-form";
import { BedBoard } from "@/components/bed-board";
import { pickRooms } from "@/lib/rooms";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { createTenant } from "@/app/actions/tenants";
import { CopyButton } from "@/components/copy-button";
import { WhatsAppIcon } from "@/components/icons";
import { qrDataUrl } from "@/lib/qr";
import { AgreementView } from "@/components/agreement-view";
import { DraftKeeper } from "@/components/draft-keeper";
import { TabPanels } from "@/components/tab-panels";
import { SheetButton } from "@/components/sheet";
import { WaNote } from "@/components/wa-note";
import { AgreementTerms } from "@/components/agreement-doc";
import { appOrigin } from "@/lib/url";
import { propertyReady } from "@/lib/property-ready";

// Reading an ID photo can take a few seconds.
export const maxDuration = 60;

// What a half-filled Add tenant form keeps on this phone for a day (never the ID number or photo).
const DRAFT_FIELDS = [
  "name",
  "phone",
  "gender",
  "email",
  "occupation",
  "emergencyName",
  "emergencyPhone",
  "permanentAddress",
  "language",
];

export const metadata = { title: "Add tenant" };

export default async function NewTenantPage({
  searchParams,
}: {
  searchParams: Promise<{
    bed?: string;
    property?: string;
    join?: string;
    lead?: string;
    link?: string;
    tab?: string;
  }>;
}) {
  const { bed, property, join, lead, link, tab } = await searchParams;
  const owner = await requireCap("tenants.manage");
  const { t, lang } = await getT();
  const opt = (k: Parameters<typeof t>[0]) => `${t(k)} · ${t("optional")}`;
  const [beds, rooms] = await Promise.all([
    vacantBeds(owner.id),
    pickRooms(owner.id),
  ]);
  const jr = join
    ? await db.joinRequest.findFirst({
        where: { id: join, ownerId: owner.id, status: "PENDING" },
      })
    : null;
  const ld =
    !jr && lead
      ? await db.lead.findFirst({ where: { id: lead, ownerId: owner.id } })
      : null;
  const pre =
    jr ??
    (ld ? { name: ld.name, phone: ld.phone, propertyId: ld.propertyId } : null);
  // Someone who already lives here filled the form: start from the bed, date, rent and deposit they said, for the owner to check against the register.
  const claim = jr?.existing ? jr : null;
  const claimedBedFree =
    !!claim?.bedId && beds.some((b) => b.id === claim.bedId);
  const claimedBed = claim?.bedId
    ? rooms
        .flatMap((r) => r.beds.map((b) => ({ ...b, room: r.number })))
        .find((b) => b.id === claim.bedId)
    : undefined;
  const defaultBed =
    bed ??
    (claimedBedFree ? claim!.bedId! : undefined) ??
    beds.find((b) => b.propertyId === (property ?? pre?.propertyId))?.id;

  // The other way in: the tenant fills the Join form themselves (QR at the reception, or the link on WhatsApp).
  const properties = await db.property.findMany({
    where: { ownerId: owner.id },
    select: { id: true, name: true, address: true, city: true },
    orderBy: { createdAt: "asc" },
  });
  const pick =
    properties.find(
      (p) =>
        p.id ===
        (property ??
          pre?.propertyId ??
          beds.find((b) => b.id === bed)?.propertyId),
    ) ?? properties[0];
  const joinUrl = pick ? `${await appOrigin()}/join/${pick.id}` : null;
  const joinQr = joinUrl ? await qrDataUrl(joinUrl, 360) : null;
  // The second link, for people who already live here: it appears only when the property is set up (rooms, beds and rent).
  const stayReady = pick ? (await propertyReady(pick.id)).ready : false;
  const stayUrl =
    pick && stayReady ? `${await appOrigin()}/join/${pick.id}?stay=1` : null;
  const stayQr = stayUrl ? await qrDataUrl(stayUrl, 360) : null;
  const selfFill = !jr && pick && joinUrl && joinQr && (
    <SheetButton
      label={t("selfFillOpen")}
      title={t("selfFillOpen")}
      className="btn-secondary"
      wide
      openByDefault={link === "1"}
      testid="self-fill-open"
    >
      <div data-testid="self-fill">
        <p className="text-sm text-muted">{t("selfFillSub")}</p>
        {properties.length > 1 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {properties.map((p) => (
              <Link
                key={p.id}
                href={`/tenants/new?property=${p.id}&link=1`}
                className={`rounded-lg px-3 py-2 text-sm font-semibold ${p.id === pick.id ? "bg-brand-600 text-white" : "bg-white text-muted ring-1 ring-line"}`}
              >
                {p.name}
              </Link>
            ))}
          </div>
        )}
        <TabPanels
          testid="self-fill-tabs"
          initial={tab}
          tabs={[
            {
              id: "new",
              label: t("selfFillTabNew"),
              body: (
                <div>
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={joinQr}
                      alt={t("joinQrScan")}
                      className="h-40 w-40 shrink-0 rounded-lg ring-1 ring-line"
                      data-testid="self-fill-qr"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <p
                        className="font-mono text-sm break-all text-brand-900"
                        data-testid="self-fill-link"
                      >
                        {joinUrl}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <a
                          className="btn-wa"
                          target="_blank"
                          rel="noreferrer"
                          href={`https://wa.me/?text=${encodeURIComponent(t("selfFillShare", { pg: pick.name, url: joinUrl }))}`}
                        >
                          <WhatsAppIcon className="h-4 w-4" />{" "}
                          {t("selfFillSend")}
                        </a>
                        <CopyButton text={joinUrl} />
                        <Link
                          href={`/properties/${pick.id}/qr`}
                          className="btn-secondary"
                        >
                          {t("selfFillPrint")}
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              ),
            },
            {
              id: "stay",
              label: t("selfFillTabStay"),
              body: (
                <div data-testid="stay-link">
                  {stayUrl && stayQr ? (
                    <>
                      <p className="mt-1 text-sm text-muted">
                        {t("selfFillStaySub")}
                      </p>
                      <div className="mt-2 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={stayQr}
                          alt={t("joinQrStayScan")}
                          className="h-40 w-40 shrink-0 rounded-lg ring-1 ring-line"
                          data-testid="stay-qr"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <p
                            className="font-mono text-sm break-all text-brand-900"
                            data-testid="stay-link-url"
                          >
                            {stayUrl}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <a
                              className="btn-wa"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://wa.me/?text=${encodeURIComponent(t("selfFillStayShare", { pg: pick.name, url: stayUrl }))}`}
                            >
                              <WhatsAppIcon className="h-4 w-4" />{" "}
                              {t("selfFillSend")}
                            </a>
                            <CopyButton text={stayUrl} />
                            <Link
                              href={`/properties/${pick.id}/qr?for=stay`}
                              className="btn-secondary"
                            >
                              {t("selfFillPrint")}
                            </Link>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p
                      className="mt-1 rounded-lg bg-canvas px-3 py-2 text-sm text-muted"
                      data-testid="stay-link-not-ready"
                    >
                      {t("selfFillStayNotReady")}
                    </p>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    </SheetButton>
  );

  return (
    <>
      <PageHeader
        back={{ href: "/tenants", label: t("tenantsTitle") }}
        title={t("addATenant")}
        subtitle={t("onboardSub")}
      />
      {selfFill && <div className="mb-4">{selfFill}</div>}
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
        <ActionForm
          action={createTenant}
          submitLabel={t("addTenant")}
          className="space-y-6"
        >
          {!pre && <DraftKeeper id="tenant" fields={DRAFT_FIELDS} />}
          {jr && <input type="hidden" name="joinId" value={jr.id} />}
          {ld && <input type="hidden" name="leadId" value={ld.id} />}
          {jr && (
            <p className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-700">
              {t("joinPrefilled", { name: jr.name })}
            </p>
          )}
          {claim && (
            <div
              className="space-y-1 rounded-lg bg-marigold-100 px-4 py-3 text-sm text-marigold-700"
              data-testid="existing-claim"
            >
              <p className="font-semibold">
                {t("joinClaimLine", {
                  room: claimedBed?.room ?? "?",
                  bed: claimedBed?.label ?? "?",
                  rent: rupees(claim.claimedRent ?? 0),
                  deposit: rupees(claim.claimedDeposit ?? 0),
                  date: claim.moveInDate
                    ? fmtDate(claim.moveInDate, lang)
                    : "?",
                })}
              </p>
              <p>{t("joinCheckRegister")}</p>
              <p>{t("existingAddNote")}</p>
              {claim.bedId && !claimedBedFree && (
                <p className="font-semibold text-red-700">
                  {t("joinBedTaken")}
                </p>
              )}
            </div>
          )}
          <Card title={t("tenantDetails")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("fullName")}>
                <input
                  className="input"
                  name="name"
                  defaultValue={pre?.name}
                  required
                />
              </Field>
              <Field label={t("mobile")}>
                <input
                  className="input"
                  name="phone"
                  type="tel"
                  defaultValue={pre?.phone}
                  placeholder="98xxxxxxxx"
                  required
                />
              </Field>
              <GenderField
                label={t("gender")}
                options={[
                  { value: "MALE", label: t("genderMale") },
                  { value: "FEMALE", label: t("genderFemale") },
                ]}
                defaultValue={jr?.gender}
                required
              />
              <Field label={opt("email")}>
                <input
                  className="input"
                  name="email"
                  type="email"
                  defaultValue={jr?.email ?? ""}
                />
              </Field>
              <Field label={opt("occupation")}>
                <input
                  className="input"
                  name="occupation"
                  defaultValue={jr?.occupation ?? ""}
                />
              </Field>
              <div className="sm:col-span-2">
                <span className="label">{opt("idPhotoLabel")}</span>
                <IdProofInput
                  current={
                    jr
                      ? {
                          photoUrl: jr.idPhotoMime
                            ? `/tenants/joining/${jr.id}/id-photo`
                            : null,
                          type: jr.idType,
                          number: jr.idNumber,
                          pdf: jr.idPhotoMime === "application/pdf",
                        }
                      : undefined
                  }
                />
              </div>
              <Field label={opt("emergencyName")}>
                <input
                  className="input"
                  name="emergencyName"
                  defaultValue={jr?.emergencyName ?? ""}
                />
              </Field>
              <Field label={opt("emergencyPhone")}>
                <input
                  className="input"
                  name="emergencyPhone"
                  type="tel"
                  defaultValue={jr?.emergencyPhone ?? ""}
                />
              </Field>
              <Field label={opt("permanentAddress")} className="sm:col-span-2">
                <input
                  className="input"
                  name="permanentAddress"
                  defaultValue={jr?.permanentAddress ?? ""}
                  maxLength={300}
                />
              </Field>
              <Field label={t("tenantLanguage")} hint={t("tenantLanguageHint")}>
                <select
                  className="input"
                  name="language"
                  defaultValue={jr?.language ?? lang}
                >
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
              <BedBoard
                rooms={rooms}
                defaultBed={defaultBed}
                defaultRent={claim?.claimedRent ?? undefined}
                settings={
                  <>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field label={t("moveInDate")}>
                        <input
                          className="input"
                          type="date"
                          name="moveInDate"
                          defaultValue={
                            claim?.moveInDate
                              ? toDateInput(claim.moveInDate)
                              : toDateInput(today())
                          }
                          required
                        />
                      </Field>
                      <Field
                        label={t("rentDueDayShort")}
                        hint={t("rentDueDayHint")}
                      >
                        <input
                          className="input"
                          name="rentDueDay"
                          inputMode="numeric"
                          placeholder={t("phDueDay")}
                        />
                      </Field>
                      <Field label={t("depositRs")}>
                        <input
                          className="input"
                          name="deposit"
                          inputMode="numeric"
                          placeholder="0"
                          defaultValue={claim?.claimedDeposit ?? ""}
                        />
                      </Field>
                    </div>
                    <div className="grid gap-4 rounded-xl bg-canvas p-4 sm:grid-cols-2">
                      <Field
                        label={t("collectedToday")}
                        hint={t("collectedTodayHint")}
                      >
                        <input
                          className="input"
                          name="paidNow"
                          inputMode="numeric"
                          placeholder="0"
                        />
                      </Field>
                      <Field label={t("paidVia")}>
                        <select
                          className="input"
                          name="method"
                          defaultValue="UPI"
                        >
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
                    <WaNote>{t("waNoteWelcome")}</WaNote>
                    {/* Shown to the new tenant by the staff member. Nothing is asked or signed in the app. */}
                    <div className="space-y-1">
                      <p className="text-sm text-muted">{t("agrStaffNote")}</p>
                      <AgreementView
                        agreement={
                          <AgreementTerms
                            lang={lang}
                            ownerName={owner.name}
                            business={
                              owner.businessName ?? pick?.name ?? owner.name
                            }
                            place={
                              pick
                                ? [pick.name, pick.address, pick.city]
                                    .filter(Boolean)
                                    .join(", ")
                                : (owner.businessName ?? owner.name)
                            }
                            noticeDays={owner.noticeDays}
                            houseRules={owner.houseRules}
                          />
                        }
                      />
                    </div>
                  </>
                }
              />
            </div>
          </Card>
        </ActionForm>
      )}
    </>
  );
}
