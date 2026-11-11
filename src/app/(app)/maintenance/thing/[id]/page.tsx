import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { addDays, diffDays, toDateInput, today } from "@/lib/dates";
import { fmtDate, rupees, whatsappNumber } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { vendorMessage } from "@/lib/upkeep";
import { everyText, thingIcon } from "@/lib/things";
import { removeThing, saveThing } from "@/app/actions/maintenance";
import { ActionForm } from "@/components/action-form";
import { ActionButton } from "@/components/today-actions";
import { DonePanel } from "@/components/maintenance-panels";
import { ThingFields } from "@/components/thing-form";
import { PhotoThumb } from "@/components/photo-lightbox";
import { SheetButton } from "@/components/sheet";
import { Badge, Card, PageHeader } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";

export const metadata = { title: "Maintenance" };

/** One thing the PG looks after: when it is next due, who does it, warranty and contract, and everything done to it. */
export default async function ThingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { owner, role } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const asOf = today();
  const properties = await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } });

  if (id === "new") {
    if (!isOwner) notFound();
    return (
      <>
        <PageHeader title={t("mtAddOther")} />
        <Link href="/maintenance?tab=list" className="mb-4 inline-block text-sm font-semibold text-brand-600">
          ← {t("mtTabList")}
        </Link>
        <Card>
          <ActionForm action={saveThing.bind(null, null)} submitLabel={t("save")} cols resetOnSuccess>
            <ThingFields properties={properties} defaultDate={toDateInput(asOf)} />
          </ActionForm>
        </Card>
      </>
    );
  }

  const j = await db.recurringJob.findFirst({ where: { id, ownerId: owner.id } });
  if (!j) notFound();
  const entries = await db.careEntry.findMany({
    where: { ownerId: owner.id, jobId: j.id },
    orderBy: { at: "desc" },
    take: 30,
    include: { photos: { select: { id: true }, take: 1 } },
  });
  // Service history from before the care log, so nothing is missing.
  const seen = new Set(entries.map((e) => e.serviceLogId).filter(Boolean));
  const oldLogs = (await db.serviceLog.findMany({ where: { ownerId: owner.id, jobId: j.id }, orderBy: { doneOn: "desc" }, take: 30 })).filter((l) => !seen.has(l.id));
  const history = [
    ...entries.map((e) => ({ key: e.id, at: e.at, amount: e.amount, by: e.byName, proof: e.proof, billState: e.billState, photo: e.photos[0]?.id ?? null, kind: e.kind })),
    ...oldLogs.map((l) => ({ key: l.id, at: l.doneOn, amount: l.cost, by: l.byName ?? "", proof: "TAP", billState: null as string | null, photo: null as string | null, kind: "SERVICE" })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const yearAgo = addDays(asOf, -365);
  const spent = history.filter((h) => h.at >= yearAgo).reduce((n, h) => n + (h.amount ?? 0), 0);
  const e = everyText(j.everyDays);
  const every = e.unit === "none" ? t("mtNoSchedule") : t(`mtEvery${e.n === 1 ? "1" : ""}_${e.unit}` as MsgKey, { n: e.n });
  const daysTo = (d: Date) => diffDays(d, asOf);
  const dateChip = (d: Date | null, soonDays = 30) => {
    if (!d) return <span className="text-muted">{t("mtNone")}</span>;
    const n = daysTo(d);
    if (n < 0) return <Badge tone="red">{t("mtEnded", { date: fmtDate(d, lang) })}</Badge>;
    if (n <= soonDays) return <Badge tone="amber">{t("mtEndsIn", { n, date: fmtDate(d, lang) })}</Badge>;
    return <span>{fmtDate(d, lang)}</span>;
  };
  const dueN = daysTo(j.nextDue);
  const wa = j.vendorPhone
    ? `https://wa.me/${whatsappNumber(j.vendorPhone)}?text=${encodeURIComponent(vendorMessage({ vendor: j.vendorName, service: j.title, pg: owner.businessName ?? owner.name, date: fmtDate(j.nextDue, "en") }))}`
    : null;
  const proofChip = (h: (typeof history)[number]) =>
    h.billState === "NEEDED" ? <Badge tone="amber">{t("wcPfNoBill").replace(" · ", "")}</Badge> : h.billState === "NOT_GIVEN" ? <Badge tone="red">{t("clNoBillGiven")}</Badge> : h.proof === "BILL" ? <Badge tone="green">{t("clProofBill")}</Badge> : h.proof === "PHOTO" ? <Badge tone="green">{t("clProofPhoto")}</Badge> : <Badge>{t("clProofTap")}</Badge>;

  return (
    <>
      <PageHeader title={`${thingIcon(j)} ${j.title}`} subtitle={j.location ?? undefined} />
      <Link href={isOwner ? "/maintenance?tab=list" : "/maintenance"} className="mb-4 inline-block text-sm font-semibold text-brand-600">
        ← {isOwner ? t("mtTabList") : t("mtTabTodo")}
      </Link>
      <div className="grid max-w-3xl gap-4">
        <Card>
          <dl className="grid grid-cols-[minmax(0,10rem)_1fr] gap-x-4 gap-y-2 text-sm" data-testid="thing-facts">
            {j.everyDays > 0 && (
              <>
                <dt className="text-muted">{t("mtNextService")}</dt>
                <dd className="font-semibold">
                  {dueN < 0 ? <Badge tone="red">{t("jobLate", { n: -dueN })}</Badge> : dueN === 0 ? <Badge tone="red">{t("jobDueToday")}</Badge> : fmtDate(j.nextDue, lang)} · {every}
                </dd>
              </>
            )}
            {j.everyDays === 0 && (
              <>
                <dt className="text-muted">{t("mtHowOften")}</dt>
                <dd className="font-semibold">{every}</dd>
              </>
            )}
            <dt className="text-muted">{t("mtDoneBy")}</dt>
            <dd className="font-semibold">
              {j.vendorName ?? <span className="text-muted">{t("mtNone")}</span>}
              {j.vendorPhone ? ` · ${j.vendorPhone}` : ""}
            </dd>
            <dt className="text-muted">{t("mtWarranty")}</dt>
            <dd className="font-semibold">{dateChip(j.warrantyUntil)}</dd>
            <dt className="text-muted">{t("mtAmc")}</dt>
            <dd className="font-semibold">{dateChip(j.amcUntil)}</dd>
            {j.cost && isOwner ? (
              <>
                <dt className="text-muted">{t("mtUsualCost")}</dt>
                <dd className="font-semibold">{rupees(j.cost)}</dd>
              </>
            ) : null}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            {j.active && <DonePanel thingId={j.id} title={j.title} usualCost={j.cost} next={j.everyDays > 0 ? fmtDate(addDays(asOf, j.everyDays), lang) : null} every={j.everyDays > 0 ? every : null} />}
            {j.vendorPhone && (
              <a className="btn-secondary btn-sm" href={`tel:${j.vendorPhone}`}>
                {t("svcCall")}
              </a>
            )}
            {wa && (
              <a className="btn-wa btn-sm" href={wa} target="_blank" rel="noreferrer">
                <WhatsAppIcon className="h-4 w-4" /> WhatsApp
              </a>
            )}
          </div>
        </Card>

        <section className="space-y-2">
          <h2 className="text-xs font-bold tracking-wide text-muted uppercase">{t("mtHistory")}</h2>
          {history.length === 0 ? (
            <p className="text-sm text-muted">{t("svcHistoryNone")}</p>
          ) : (
            <ul className="divide-y divide-line rounded-2xl border border-line bg-white" data-testid="thing-history">
              {history.map((h) => (
                <li key={h.key} className="flex items-center gap-3 p-3">
                  {h.photo ? <PhotoThumb src={`/maintenance/photo/${h.photo}`} alt={j.title} className="h-12 w-12" /> : <span className="grid h-12 w-12 place-items-center rounded-lg bg-canvas text-[10px] text-muted">{t("clNoPhotoShort")}</span>}
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block font-semibold text-brand-900">
                      {fmtDate(today(h.at), lang)}
                      {h.amount ? ` · ${rupees(h.amount)}` : ""}
                      {h.kind === "EQUIPMENT" ? ` · ${t("mtDatesUpdated")}` : ""}
                    </span>
                    <span className="text-muted">{h.by}</span>
                  </span>
                  {proofChip(h)}
                </li>
              ))}
            </ul>
          )}
          {isOwner && spent > 0 && <p className="text-sm text-muted">{t("mtSpent12", { amt: rupees(spent) })}</p>}
        </section>

        {isOwner && (
          <div>
            <SheetButton label={t("svcEdit")} title={t("svcEdit")} className="btn-secondary" wide>
              <div>
              <ActionForm action={saveThing.bind(null, j.id)} submitLabel={t("save")} cols>
                <ThingFields
                  properties={properties}
                  defaultDate={toDateInput(asOf)}
                  initial={{
                    kind: j.kind,
                    title: j.title,
                    every: j.everyDays,
                    nextDue: toDateInput(j.nextDue),
                    vendorName: j.vendorName,
                    vendorPhone: j.vendorPhone,
                    cost: j.cost,
                    remindDays: j.remindDays,
                    location: j.location,
                    warrantyUntil: j.warrantyUntil ? toDateInput(j.warrantyUntil) : null,
                    amcUntil: j.amcUntil ? toDateInput(j.amcUntil) : null,
                    propertyId: j.propertyId,
                  }}
                />
              </ActionForm>
              <div className="mt-3">
                <ActionButton action={removeThing.bind(null, j.id)} label={t("mtRemove")} className="btn-danger btn-sm" confirm={t("mtRemoveConfirm")} />
              </div>
            </div>
          </SheetButton>
          </div>
        )}
      </div>
    </>
  );
}
