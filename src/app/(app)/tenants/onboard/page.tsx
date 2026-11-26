import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { OnboardPanel, type OnboardClaim } from "@/components/onboard-panel";
import { loadWaitingClaims } from "@/lib/stay-claims";

export const metadata = { title: "Onboard current tenants" };

export default async function OnboardPage() {
  const owner = await requireCap("tenants.manage");
  const { t, lang } = await getT();
  const { claims } = await loadWaitingClaims(owner.id);
  const [added, beds] = await Promise.all([
    db.joinRequest.findMany({
      where: { ownerId: owner.id, existing: true, status: "APPROVED", checkedAt: { not: null } },
      select: { id: true, name: true, checkedBy: true, checkedAt: true, checkMethod: true, confirmedRent: true, claimedRent: true, confirmedDeposit: true, claimedDeposit: true },
      orderBy: { checkedAt: "desc" },
      take: 50,
    }),
    db.bed.findMany({
      where: { room: { property: { ownerId: owner.id } }, tenants: { none: { status: { in: ["ACTIVE", "NOTICE"] } } } },
      select: { id: true, label: true, room: { select: { number: true, property: { select: { name: true } } } } },
    }),
  ]);
  const claimedBeds = new Set((await db.joinRequest.findMany({ where: { ownerId: owner.id, status: "PENDING", existing: true, bedId: { not: null } }, select: { bedId: true } })).map((x) => x.bedId));
  const free = beds
    .filter((b) => !claimedBeds.has(b.id))
    .sort((a, b) => a.room.number.localeCompare(b.room.number, undefined, { numeric: true }) || a.label.localeCompare(b.label));
  const cards: OnboardClaim[] = claims.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    room: c.roomNumber,
    bed: c.bedLabel,
    property: c.propertyName,
    rent: c.rent,
    deposit: c.deposit,
    since: c.moveInDate ? fmtDate(c.moveInDate, lang) : "?",
    idLine: c.idNumber ? `${c.idType ?? "ID"} · ${c.idNumber}` : "—",
    hasPhoto: !!c.idPhotoMime,
    leave: c.leaveDate ? fmtDate(c.leaveDate, lang) : null,
    flags: c.flags,
  }));
  return (
    <>
      <PageHeader back={{ href: "/tenants", label: t("tenantsTitle") }} title={t("obTitle")} subtitle={t("obSub")} />
      {claims.length === 0 ? <EmptyState title={t("obNone")} body={t("obNoneBody")} /> : null}
      <OnboardPanel claims={cards} />
      {added.length > 0 && (
        <Card className="mt-4">
          <h2 className="font-bold text-brand-900">{t("obAddedTitle", { n: added.length })}</h2>
          <ul className="mt-2 divide-y divide-line text-sm" data-testid="onboard-added">
            {added.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="font-semibold text-brand-900">{a.name}</span>
                <span className="text-muted">
                  ₹{(a.confirmedRent ?? a.claimedRent ?? 0).toLocaleString("en-IN")} + ₹{(a.confirmedDeposit ?? a.claimedDeposit ?? 0).toLocaleString("en-IN")} · {a.checkedBy} · {a.checkedAt ? fmtDate(a.checkedAt, lang) : ""} · {a.checkMethod}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {free.length > 0 && (
        <Card className="mt-4">
          <h2 className="font-bold text-brand-900">{t("obUnclaimedTitle", { n: free.length })}</h2>
          <p className="mt-1 text-sm text-muted">{t("obUnclaimedNote")}</p>
          <p className="mt-2 text-sm text-brand-900" data-testid="onboard-unclaimed">
            {free.map((b) => `${b.room.number}/${b.label}`).join(" · ")}
          </p>
        </Card>
      )}
    </>
  );
}
