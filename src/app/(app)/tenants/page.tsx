import { FilterChips } from "@/components/filter-chips";
import { settle } from "@/lib/settlement";
import { tenantCodeText } from "@/lib/ids";
import Link from "next/link";
import { ActionsSheet } from "@/components/actions-sheet";
import { db } from "@/lib/db";
import { parseCode } from "@/lib/ids";
import { requireActor } from "@/lib/auth";
import { allowed } from "@/lib/permissions";
import { fmtDate, rupees } from "@/lib/format";
import { syncRentCharges, tenantBalances } from "@/lib/ledger";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { getT } from "@/lib/i18n/server";
import { TenantStatusBadge } from "@/components/tenant-status";
import type { MsgKey } from "@/lib/i18n";

export const metadata = { title: "Tenants" };

const TABS: { key: string; label: MsgKey; statuses: string[] }[] = [
  { key: "current", label: "tabCurrent", statuses: ["ACTIVE", "NOTICE"] },
  { key: "dues", label: "tabDues", statuses: ["ACTIVE", "NOTICE", "MOVED_OUT"] },
  { key: "notice", label: "tabNotice", statuses: ["NOTICE"] },
  { key: "past", label: "tabPast", statuses: ["MOVED_OUT"] },
];

export default async function TenantsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; q?: string; p?: string }>;
}) {
  const { tab = "current", q = "", p = "" } = await searchParams;
  const { owner, role, roles } = await requireActor();
  const isOwner = role === "OWNER";
  const canAdd = isOwner || allowed({ owner: isOwner, roles }, "tenants.manage");
  const { t, lang } = await getT();
  const active = TABS.find((t) => t.key === tab) ?? TABS[0];
  await syncRentCharges(owner.id);
  const joining = isOwner ? await db.joinRequest.count({ where: { ownerId: owner.id, status: "PENDING", existing: false } }) : 0;
  const onboarding = isOwner ? await db.joinRequest.count({ where: { ownerId: owner.id, status: "PENDING", existing: true } }) : 0;
  const code = parseCode(q);
  const properties = await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  // A property only narrows the list when the link or the owner picked one. Nothing is remembered from the last visit.
  const property = properties.find((x) => x.id === p) ?? null;
  const [tenants, balances] = await Promise.all([
    db.tenant.findMany({
      where: {
        ownerId: owner.id,
        status: { in: active.statuses },
        ...(property ? { propertyId: property.id } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { phone: { contains: q } },
                { email: { contains: q, mode: "insensitive" as const } },
                { bed: { room: { number: { equals: q, mode: "insensitive" as const } } } },
                ...(code?.kind === "tenant" ? ["code" in code ? [{ code: code.code }, ...(code.n ? [{ tenantNo: code.n }] : [])] : [{ tenantNo: code.n }]].flat() : []),
              ],
            }
          : {}),
      },
      include: { property: true, bed: { include: { room: true } } },
      orderBy: { name: "asc" },
    }),
    tenantBalances(owner.id),
  ]);
  // A tenant who has left and has nothing left to settle (no dues, no deposit to give back) drops off the
  // list by itself. Searching still finds them, so their history is never lost.
  const settledAway = (t: (typeof tenants)[number]) => {
    if (t.status !== "MOVED_OUT" || q) return false;
    const b = balances.get(t.id);
    return !!b && b.outstanding === 0 && settle({ deposit: t.deposit, outstanding: b.outstanding, advance: b.advance, refunded: b.refunded }).refund === 0;
  };
  const listed = tenants.filter((t) => !settledAway(t));
  const rows =
    active.key === "dues"
      ? listed
          .filter((t) => (balances.get(t.id)?.outstanding ?? 0) > 0)
          .sort((a, b) => balances.get(b.id)!.outstanding - balances.get(a.id)!.outstanding)
      : listed;

  return (
    <>
      <PageHeader
        title={t("tenantsTitle")}
        subtitle={t("tenantsSub")}
        actions={
          canAdd ? (
            <>
              <Link href="/tenants/new" className="btn-primary" data-testid="tenants-add">
                {t("addTenant")}
              </Link>
              <Link href="/tenants/import" className="btn-secondary max-md:hidden">
                {t("impBtn")}
              </Link>
              <Link href="/tenants/register" className="btn-secondary max-md:hidden">
                {t("regBtn")}
              </Link>
              <ActionsSheet label={`⋯ ${t("moreActions")}`} title={t("moreActions")} items={[{ href: "/tenants/import", label: t("impBtn") }, { href: "/tenants/register", label: t("regBtn") }]} />
            </>
          ) : undefined
        }
      />
      {canAdd && (
        <Link href="/tenants/new" className="fab" data-testid="fab">
          <span aria-hidden className="text-2xl leading-none">+</span> {t("addTenant")}
        </Link>
      )}
      {onboarding > 0 && (
        <Link
          href="/tenants/onboard"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-marigold-100 px-4 py-3 text-base font-semibold text-marigold-700 hover:bg-marigold-400/30"
          data-testid="onboard-banner"
        >
          <span>{t("obBanner", { n: onboarding })}</span>
          <span aria-hidden>→</span>
        </Link>
      )}
      {joining > 0 && (
        <Link
          href="/tenants/joining"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl bg-marigold-100 px-4 py-3 text-base font-semibold text-marigold-700 hover:bg-marigold-400/30"
        >
          <span>{t("joiningBanner", { n: joining })}</span>
          <span aria-hidden>→</span>
        </Link>
      )}
      <div className="mb-3 flex flex-col gap-2 sm:mb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl bg-white p-1 ring-1 ring-line">
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              href={`/tenants?tab=${tab.key}${property ? `&p=${property.id}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap ${
                tab.key === active.key ? "bg-brand-600 text-white" : "text-muted hover:text-ink"
              }`}
            >
              {t(tab.label)}
            </Link>
          ))}
        </div>
        <form className="sm:w-64">
          <input type="hidden" name="tab" value={active.key} />
          {property && <input type="hidden" name="p" value={property.id} />}
          <input className="input" name="q" defaultValue={q} placeholder={t("searchTenants")} aria-label={t("searchTenants")} />
        </form>
      </div>

      {properties.length > 1 && (
        <div className="mb-3 sm:mb-4" data-testid="tenant-properties">
          <FilterChips
            label={t("tenantsTitle")}
            chips={[
              { key: "all", label: t("ptAll"), n: null, href: `/tenants?tab=${active.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`, on: !property },
              ...properties.map((x) => ({ key: `p-${x.id}`, label: x.name, n: null, href: `/tenants?tab=${active.key}&p=${x.id}${q ? `&q=${encodeURIComponent(q)}` : ""}`, on: property?.id === x.id })),
            ]}
          />
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState
          title={q ? t("noMatch") : t("noTenantsHere")}
          body={active.key === "current" ? t("noTenantsBody") : undefined}
          action={
            isOwner && active.key === "current" && !q ? (
              <Link href="/tenants/new" className="btn-primary">
                {t("addTenant")}
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
        <ul className="space-y-2 md:hidden">
          {rows.map((tn) => {
            const b = balances.get(tn.id);
            return (
              <li key={tn.id}>
                <Link href={`/tenants/${tn.id}`} className="card flex items-center justify-between gap-3 p-3.5 active:bg-canvas">
                  <span className="min-w-0">
                    <span className="block truncate text-base font-semibold text-brand-900">{tn.name}</span>
                    <span className="block text-sm text-muted">
                      {tn.property.name}
                      {tn.bed ? ` · ${t("roomBed", { r: tn.bed.room.number, b: tn.bed.label })}` : ""}
                    </span>
                    <span className="block text-sm text-muted">
                      {rupees(tn.monthlyRent)} · {tn.phone}
                    </span>
                    <span className="block font-mono text-xs text-muted">{tenantCodeText(tn.code)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {b && b.outstanding > 0 ? (
                      <Badge tone="red">{t("dueAmt", { amt: rupees(b.outstanding) })}</Badge>
                    ) : b && b.advance > 0 ? (
                      <Badge tone="green">{t("advanceAmt", { amt: rupees(b.advance) })}</Badge>
                    ) : b && b.unconfirmed > 0 ? (
                      <Badge tone="amber">{t("pgCheck")}</Badge>
                    ) : (
                      <Badge tone="green">{t("settled")}</Badge>
                    )}
                    <span className="mt-1 block">
                      <TenantStatusBadge status={tn.status} />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="card hidden overflow-x-auto md:block">
          <table className="table">
            <thead>
              <tr>
                <th>{t("colTenant")}</th>
                <th>{t("mobile")}</th>
                <th>{t("colTenantId")}</th>
                <th>{t("status")}</th>
                <th>{t("colProperty")}</th>
                <th>{t("colRoom")}</th>
                <th>{t("colBed")}</th>
                <th className="text-right">{t("colRent")}</th>
                <th>{t("colSince")}</th>
                <th className="text-right">{t("colBalance")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((tn) => {
                const b = balances.get(tn.id);
                return (
                  <tr key={tn.id} className="row-click">
                    <td>
                      <Link href={`/tenants/${tn.id}`} className="row-link font-medium text-brand-900 hover:underline">
                        {tn.name}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap">{tn.phone}</td>
                    <td className="whitespace-nowrap font-mono text-sm" data-testid="tenant-code">{tenantCodeText(tn.code)}</td>
                    <td><TenantStatusBadge status={tn.status} /></td>
                    <td>{tn.property.name}</td>
                    <td className="whitespace-nowrap">{tn.bed ? tn.bed.room.number : "—"}</td>
                    <td className="whitespace-nowrap">{tn.bed ? tn.bed.label : "—"}</td>
                    <td className="whitespace-nowrap text-right">{rupees(tn.monthlyRent)}</td>
                    <td className="whitespace-nowrap text-muted">{fmtDate(tn.moveInDate, lang)}</td>
                    <td className="text-right">
                      {b && b.outstanding > 0 ? (
                        <Badge tone="red">{t("dueAmt", { amt: rupees(b.outstanding) })}</Badge>
                      ) : b && b.advance > 0 ? (
                        <Badge tone="green">{t("advanceAmt", { amt: rupees(b.advance) })}</Badge>
                      ) : b && b.unconfirmed > 0 ? (
                        <Badge tone="amber">{t("pgCheck")}</Badge>
                      ) : (
                        <Badge tone="green">{t("settled")}</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </>
  );
}
