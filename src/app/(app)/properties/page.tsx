import Link from "next/link";
import { db } from "@/lib/db";
import { propertyCode } from "@/lib/ids";
import { requireCap } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Card, EmptyState, Field, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { createProperty } from "@/app/actions/properties";
import { CityPicker } from "@/components/city-picker";
import { MapLocationField } from "@/components/map-location-field";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Properties" };

export default async function PropertiesPage() {
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const properties = await db.property.findMany({
    where: { ownerId: owner.id },
    orderBy: { createdAt: "asc" },
    include: {
      rooms: { select: { beds: { select: { id: true } } } },
      tenants: { where: { status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true } },
    },
  });

  return (
    <>
      <PageHeader title={t("propsTitle")} subtitle={t("propsSub")} />
      <div className="space-y-4">
        <div>
          <SheetButton label={"+ " + t("addProperty")} title={t("addProperty")} className="btn-primary">
          <ActionForm action={createProperty} submitLabel={t("addPropertyBtn")} cols>
            <Field label={t("propertyName")}>
              <input className="input" name="name" placeholder={t("phPropName")} required />
            </Field>
            <Field label={t("address")}>
              <input className="input" name="address" placeholder={t("phAddress")} />
            </Field>
            <Field label={t("city")}>
              <CityPicker name="city" placeholder={t("phCity")} />
            </Field>
            <Field label={t("mapLabel")} hint={t("mapHint")}>
              <MapLocationField />
            </Field>
          </ActionForm>
        </SheetButton>
          </div>
        <div className="space-y-4 md:hidden">
          {properties.length === 0 && (
            <EmptyState
              title={t("noPropsTitle")}
              body={t("noPropsBody")}
            />
          )}
          {properties.map((p) => {
            const beds = p.rooms.reduce((s, r) => s + r.beds.length, 0);
            const occupied = p.tenants.length;
            const pct = beds ? Math.round((occupied / beds) * 100) : 0;
            return (
              <Link
                key={p.id}
                href={`/properties/${p.id}`}
                className="card block p-5 transition hover:border-brand-200 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-semibold text-brand-900">{p.name}</h2>
                    <p className="font-mono text-xs text-muted">{propertyCode(p.propertyNo)}</p>
                    <p className="text-sm text-muted">
                      {[p.address, p.city].filter(Boolean).join(", ") || t("noAddress")}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-brand-600">{t("pctFull", { pct })}</span>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-canvas">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted">
                  {t("propStats", { rooms: p.rooms.length, beds, occ: occupied, vac: beds - occupied })}
                </p>
              </Link>
            );
          })}
        </div>
        {properties.length > 0 && (
          <div className="card hidden overflow-x-auto md:block">
            <table className="table">
              <thead>
                <tr>
                  <th>{t("colProperty")}</th>
                  <th>{t("colPropId")}</th>
                  <th>{t("address")}</th>
                  <th>{t("city")}</th>
                  <th className="text-right">{t("colRooms")}</th>
                  <th className="text-right">{t("colBeds")}</th>
                  <th className="text-right">{t("colOccupied")}</th>
                  <th className="text-right">{t("colVacant")}</th>
                  <th className="text-right">{t("colFull")}</th>
                </tr>
              </thead>
              <tbody>
                {properties.map((p) => {
                  const beds = p.rooms.reduce((s, r) => s + r.beds.length, 0);
                  const occupied = p.tenants.length;
                  const pct = beds ? Math.round((occupied / beds) * 100) : 0;
                  return (
                    <tr key={p.id} className="row-click">
                      <td>
                        <Link href={`/properties/${p.id}`} className="row-link font-medium text-brand-900 hover:underline">{p.name}</Link>
                      </td>
                      <td className="whitespace-nowrap font-mono text-sm" data-testid="property-code">{propertyCode(p.propertyNo)}</td>
                      <td>{p.address || "—"}</td>
                      <td>{p.city || "—"}</td>
                      <td className="text-right">{p.rooms.length}</td>
                      <td className="text-right">{beds}</td>
                      <td className="text-right">{occupied}</td>
                      <td className="text-right">{beds - occupied}</td>
                      <td className="text-right font-semibold text-brand-600">{pct}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
