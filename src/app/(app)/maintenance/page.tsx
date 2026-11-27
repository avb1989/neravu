import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { addDays, diffDays, parseDateInput, today } from "@/lib/dates";
import { fmtDate, rupees, whatsappNumber } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { localeFor, type MsgKey } from "@/lib/i18n";
import { assetAlerts, vendorMessage } from "@/lib/upkeep";
import { AREAS, everyText, scheduled, thingIcon, thingType } from "@/lib/things";
import { maintenanceState } from "@/lib/maintenance";
import { askForPhoto, changeCareEntry, deleteCareEntry, okWithoutBill, setCarePrefs } from "@/app/actions/care";
import { problemFixed } from "@/app/actions/maintenance";
import { addChecklist, deleteChecklist } from "@/app/actions/upkeep";
import { ActionForm } from "@/components/action-form";
import { ActionButton } from "@/components/today-actions";
import { ChecklistCard } from "@/components/checklist-card";
import { AddBillButton, CareFields } from "@/components/care-fields";
import { DonePanel, ReportPanel } from "@/components/maintenance-panels";
import { PhotoThumb } from "@/components/photo-lightbox";
import { SheetButton } from "@/components/sheet";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";

export const metadata = { title: "Maintenance" };

const TABS = ["todo", "done", "list"] as const;
type Tab = (typeof TABS)[number];
// Links from before the redesign still land somewhere sensible.
const OLD: Record<string, Tab> = { services: "todo", checklists: "todo", equipment: "list", log: "done" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ tab?: string; f?: string }> }) {
  const { owner, role, staff } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const sp = await searchParams;
  const asked = sp.tab && OLD[sp.tab] ? OLD[sp.tab] : sp.tab;
  let tab: Tab = (TABS as readonly string[]).includes(asked ?? "") ? (asked as Tab) : "todo";
  if (tab === "list" && !isOwner) tab = "todo";
  const asOf = today();
  const m = await maintenanceState(owner.id, asOf);
  // First visit: nothing set up yet, so start with "What does your PG have?".
  if (isOwner && !m.things.length && !m.checklists.length && !(await cookies()).get("mt_skip")) redirect("/maintenance/setup");
  const properties = await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const pgName = (id: string | null) => (id ? properties.find((p) => p.id === id)?.name : null) ?? owner.businessName ?? owner.name;
  const jobs = m.things;
  const checklists = m.checklists;
  const careOptions = {
    checklists: checklists.map((c) => ({ id: c.id, title: c.title })),
    jobs: jobs.filter(scheduled).map((j) => ({ id: j.id, title: j.title, vendorName: j.vendorName })),
    assets: jobs.filter((j) => j.warrantyUntil || j.amcUntil || thingType(j.kind)?.machine).map((j) => ({ id: j.id, name: j.title })),
  };
  const billsNeeded = await db.careEntry.findMany({
    where: { ownerId: owner.id, billState: "NEEDED", ...(isOwner ? {} : { staffId: staff?.id ?? "-" }) },
    orderBy: { at: "desc" },
    take: 10,
  });
  const todoCount = m.problems.length + m.due.length + (m.ckTotal && m.ckDone < m.ckTotal ? 1 : 0);
  const every = (d: number) => {
    const e = everyText(d);
    return e.unit === "none" ? t("mtNoSchedule") : t(`mtEvery${e.n === 1 ? "1" : ""}_${e.unit}` as MsgKey, { n: e.n });
  };
  const dueChip = (d: Date) => {
    const n = diffDays(d, asOf);
    return n < 0 ? <Badge tone="red">{t("jobLate", { n: -n })}</Badge> : n === 0 ? <Badge tone="red">{t("jobDueToday")}</Badge> : n <= 7 ? <Badge tone="amber">{t("svcSoon", { n })}</Badge> : <Badge>{fmtDate(d, lang)}</Badge>;
  };
  const doneFor = (j: (typeof jobs)[number]) => ({
    thingId: j.id,
    title: j.title,
    usualCost: j.cost,
    next: j.everyDays > 0 ? fmtDate(addDays(asOf, j.everyDays), lang) : null,
    every: j.everyDays > 0 ? every(j.everyDays) : null,
  });

  const tabLink = (k: Tab, label: string, n = 0) => (
    <Link
      key={k}
      href={`/maintenance?tab=${k}`}
      scroll={false}
      className={`flex-1 rounded-xl px-3 py-2 text-center text-sm font-semibold whitespace-nowrap ${tab === k ? "bg-brand-600 text-white" : "text-muted"}`}
      data-testid={`tab-${k}`}
    >
      {label}
      {n > 0 && <span className={`ml-1.5 rounded-full px-1.5 text-xs ${tab === k ? "bg-white/25" : "bg-marigold-100 text-marigold-700"}`}>{n}</span>}
    </Link>
  );

  return (
    <>
      <PageHeader title={t("upkeepTitle")} subtitle={t("mtSub")} />
      <div className="mb-4 flex max-w-xl gap-1 rounded-2xl border border-line bg-white p-1">
        {tabLink("todo", t("mtTabTodo"), todoCount)}
        {tabLink("done", t("mtTabDone"))}
        {isOwner && tabLink("list", t("mtTabList"))}
      </div>
      {tab === "todo" && <TodoTab />}
      {tab === "done" && <DoneTab />}
      {tab === "list" && <ListTab />}
    </>
  );

  function TodoTab() {
    const rowCls = "flex items-center gap-3 rounded-2xl border border-line bg-white p-3";
    const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
      <section className="space-y-2">
        <h2 className="text-xs font-bold tracking-wide text-muted uppercase">{title}</h2>
        {children}
      </section>
    );
    const nothing = !m.problems.length && !m.due.length && !m.cleaning.length && !m.soon.length && !(isOwner && m.renew.length) && !billsNeeded.length;
    return (
      <div className="max-w-2xl space-y-5" data-testid="todo">
        <ReportPanel options={careOptions} />
        {nothing && <EmptyState title={t("mtAllDone")} />}
        {m.problems.length > 0 && (
          <Group title={t("mtFixNow")}>
            {m.problems.map((p) => (
              <div key={p.id} className={`${rowCls} border-l-4 border-l-red-600 bg-red-50`} data-testid="todo-problem">
                <span className="text-xl">⚠️</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-brand-900">{p.title}</span>
                  <span className="block text-sm text-muted">
                    {p.byName} · {fmtDate(today(p.at), lang)}
                    {p._count.photos ? ` · ${t("clProofPhoto")}` : ""}
                  </span>
                </span>
                <ActionButton action={problemFixed.bind(null, p.complaintId!)} label={t("wcBtnFixed")} className="btn-secondary btn-sm" />
              </div>
            ))}
          </Group>
        )}
        {m.due.length > 0 && (
          <Group title={t("mtLateOrDue")}>
            {m.due.map((j) => (
              <div key={j.id} className={`${rowCls} border-l-4 border-l-red-600`} data-testid="todo-job">
                <span className="text-xl">{thingIcon(j)}</span>
                <Link href={`/maintenance/thing/${j.id}`} className="min-w-0 flex-1">
                  <span className="block font-semibold text-brand-900">{j.title}</span>
                  <span className="block text-sm text-muted">
                    {dueChip(j.nextDue)} {j.vendorName ?? ""}
                  </span>
                </Link>
                <DonePanel {...doneFor(j)} />
              </div>
            ))}
          </Group>
        )}
        {m.cleaning.length > 0 && (
          <Group title={t("mtCleaning")}>
            {m.cleaning.map(({ checklist: c, done, hasPhoto }) => (
              <Card key={c.id}>
                <p className="mb-2 font-semibold text-brand-900">{c.title}</p>
                <ChecklistCard id={c.id} items={c.items} done={done} hasPhoto={hasPhoto} />
              </Card>
            ))}
          </Group>
        )}
        {billsNeeded.length > 0 && (
          <Group title={t("mtBillsNeeded")}>
            {billsNeeded.map((e) => (
              <div key={e.id} className={`${rowCls} border-l-4 border-l-marigold-400`} data-testid="todo-bill">
                <span className="text-xl">🧾</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-brand-900">
                    {e.title}
                    {e.amount ? ` · ${rupees(e.amount)}` : ""}
                  </span>
                  <span className="block text-sm text-muted">
                    {fmtDate(today(e.at), lang)} · {e.byName}
                    {e.vendor ? ` · ${e.vendor}` : ""}
                  </span>
                </span>
                <AddBillButton entryId={e.id} />
              </div>
            ))}
          </Group>
        )}
        {m.soon.length > 0 && (
          <Group title={t("mtNext7")}>
            {m.soon.map((j) => (
              <div key={j.id} className={`${rowCls} border-l-4 border-l-marigold-400`} data-testid="todo-soon">
                <span className="text-xl">{thingIcon(j)}</span>
                <Link href={`/maintenance/thing/${j.id}`} className="min-w-0 flex-1">
                  <span className="block font-semibold text-brand-900">{j.title}</span>
                  <span className="block text-sm text-muted">
                    {dueChip(j.nextDue)} {j.vendorName ?? ""}
                  </span>
                </Link>
                {j.vendorPhone ? (
                  <a
                    className="btn-wa btn-sm"
                    target="_blank"
                    rel="noreferrer"
                    href={`https://wa.me/${whatsappNumber(j.vendorPhone)}?text=${encodeURIComponent(vendorMessage({ vendor: j.vendorName, service: j.title, pg: pgName(j.propertyId), date: fmtDate(j.nextDue, "en") }))}`}
                  >
                    <WhatsAppIcon className="h-4 w-4" /> {t("mtBook")}
                  </a>
                ) : (
                  <DonePanel {...doneFor(j)} />
                )}
              </div>
            ))}
          </Group>
        )}
        {isOwner && m.renew.length > 0 && (
          <Group title={t("mtRenew")}>
            {m.renew.map((r) => {
              const end = r.kind === "warranty" ? r.thing.warrantyUntil! : r.thing.amcUntil!;
              const key = r.kind === "warranty" ? (r.days < 0 ? "eqWarrantyEnded" : "eqWarrantyEnds") : r.days < 0 ? "eqAmcEnded" : "eqAmcEnds";
              return (
                <Link key={`${r.thing.id}-${r.kind}`} href={`/maintenance/thing/${r.thing.id}`} className={`${rowCls} border-l-4 border-l-marigold-400`} data-testid="todo-renew">
                  <span className="text-xl">{thingIcon(r.thing)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-brand-900">{r.thing.title}</span>
                    <span className="block text-sm text-muted">{t(key as MsgKey, { date: fmtDate(end, lang) })}</span>
                  </span>
                  <span className="text-sm font-semibold text-brand-600">{t("todayCkOpen")} →</span>
                </Link>
              );
            })}
          </Group>
        )}
      </div>
    );
  }

  function ListTab() {
    const byArea = AREAS.map((a) => ({ area: a, items: jobs.filter((j) => (j.category || "OTHER") === a) })).filter((g) => g.items.length);
    return (
      <div className="max-w-2xl space-y-5" data-testid="our-list">
        <div className="flex flex-wrap gap-2">
          <Link href="/maintenance/setup" className="btn-primary">
            {t("mtAddWhat")}
          </Link>
          <Link href="/maintenance/thing/new" className="btn-secondary">
            {t("mtAddOther")}
          </Link>
        </div>
        {byArea.map((g) => (
          <section key={g.area} className="space-y-2">
            <h2 className="text-xs font-bold tracking-wide text-muted uppercase">{t(`svc_${g.area}` as MsgKey)}</h2>
            {g.items.map((j) => {
              const renew = assetAlerts(j, asOf);
              return (
                <Link key={j.id} href={`/maintenance/thing/${j.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 hover:bg-brand-50" data-testid="thing">
                  <span className="text-xl">{thingIcon(j)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-brand-900">
                      {j.title}
                      {j.location ? <span className="font-normal text-muted"> · {j.location}</span> : null}
                    </span>
                    <span className="block text-sm text-muted">
                      {every(j.everyDays)}
                      {j.warrantyUntil ? ` · ${t("mtWarrantyTill", { date: fmtDate(j.warrantyUntil, lang) })}` : ""}
                      {j.amcUntil ? ` · ${t("mtAmcTill", { date: fmtDate(j.amcUntil, lang) })}` : ""}
                    </span>
                  </span>
                  {renew.length ? <Badge tone="amber">{t("mtRenewShort")}</Badge> : j.everyDays > 0 ? dueChip(j.nextDue) : null}
                </Link>
              );
            })}
          </section>
        ))}
        {checklists.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-bold tracking-wide text-muted uppercase">{t("mtCleaningLists")}</h2>
            {checklists.map((c) => (
              <div key={c.id} className="rounded-2xl border border-line bg-white p-3" data-testid="list-checklist">
                <div className="flex items-center gap-3">
                  <span className="text-xl">🧹</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-brand-900">{c.title}</span>
                    <span className="block text-sm text-muted">{t(c.frequency === "WEEKLY" ? "mtListWeekly" : "mtListDaily", { n: c.items.length })}</span>
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 pl-9">
                  <SheetButton label={t("mtViewItems")} title={c.title} className="btn-secondary btn-sm">
                    <ul className="list-disc space-y-1.5 pl-5 text-base">
                      {c.items.map((i) => (
                        <li key={i}>{i}</li>
                      ))}
                    </ul>
                  </SheetButton>
                  <ActionButton action={deleteChecklist.bind(null, c.id)} label={t("delete")} className="btn-danger btn-sm" confirm={t("ckDeleteConfirm")} />
                </div>
              </div>
            ))}
          </section>
        )}
        <div>
          <SheetButton label={t("mtNewList")} title={t("mtNewList").replace(/^\+\s*/, "")} className="btn-secondary" testid="new-list">
            <ActionForm action={addChecklist} submitLabel={t("save")} resetOnSuccess>
              <label className="block">
                <span className="label">{t("ckName")}</span>
                <input name="title" className="input" required maxLength={80} />
              </label>
              <label className="block">
                <span className="label">{t("ckFreq")}</span>
                <select name="frequency" className="input" defaultValue="DAILY">
                  <option value="DAILY">{t("ckDaily")}</option>
                  <option value="WEEKLY">{t("ckWeekly")}</option>
                </select>
              </label>
              <label className="block">
                <span className="label">{t("ckItems")}</span>
                <textarea name="items" className="input min-h-28" required placeholder={t("mtListItemsPh")} />
              </label>
            </ActionForm>
          </SheetButton>
        </div>
        {!jobs.length && !checklists.length && <EmptyState title={t("mtListEmpty")} />}
      </div>
    );
  }

  async function DoneTab() {
    const f = ["nobill", "problems"].includes(sp.f ?? "") ? sp.f! : "all";
    const since = new Date(addDays(asOf, -30).getTime() - 5.5 * 3600_000);
    const where = {
      ownerId: owner.id,
      at: { gte: since },
      ...(f === "nobill" ? { billState: { in: ["NEEDED", "NOT_GIVEN"] } } : f === "problems" ? { kind: "PROBLEM" } : {}),
    };
    const monthStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), 1) - 5.5 * 3600_000);
    const monthSpend = isOwner
      ? ((await db.careEntry.aggregate({ where: { ownerId: owner.id, at: { gte: monthStart }, kind: { in: ["SERVICE", "EXPENSE"] }, expenseId: { not: null } }, _sum: { amount: true } }))._sum.amount ?? 0)
      : 0;
    const fmtMonth = new Intl.DateTimeFormat(localeFor(lang), { month: "long", timeZone: "UTC" }).format(asOf);
    const prefs = isOwner ? await db.owner.findUnique({ where: { id: owner.id }, select: { careMorning: true, careReport: true, liveAlerts: true } }) : null;
    const entries = await db.careEntry.findMany({ where, include: { photos: { select: { id: true, isBill: true } } }, orderBy: { at: "desc" }, take: 200 });
    const ckRuns = await db.checklistRun.findMany({
      where: { OR: entries.filter((e) => e.checklistId && e.period).map((e) => ({ checklistId: e.checklistId!, period: e.period! })) },
      select: { checklistId: true, period: true, doneItems: true, tickedAt: true },
    });
    const withBill = new Set(
      (await db.expenseReceipt.findMany({ where: { expenseId: { in: entries.map((e) => e.expenseId).filter((x): x is string => !!x) } }, select: { expenseId: true } })).map((r) => r.expenseId),
    );
    const day = (d: Date) => today(d).toISOString().slice(0, 10);
    const days = [...new Set(entries.map((e) => day(e.at)))];
    const time = (d: Date) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).format(d).toUpperCase();
    const filterLink = (k: string, label: string) => (
      <Link key={k} href={`/maintenance?tab=done${k === "all" ? "" : `&f=${k}`}`} scroll={false} className={`rounded-full px-3 py-1 text-sm font-semibold ${f === k ? "bg-brand-600 text-white" : "bg-white ring-1 ring-line"}`}>
        {label}
      </Link>
    );
    return (
      <div className="space-y-4">
        {isOwner && (
          <div className="flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3" data-testid="month-spend">
            <span className="text-sm text-muted">{t("mtMonthSpend", { month: fmtMonth })}</span>
            <span className="text-xl font-bold text-brand-900">{rupees(monthSpend)}</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {filterLink("all", t("clAll"))}
          {filterLink("nobill", t("clFNoBill"))}
          {filterLink("problems", t("clFProblems"))}
        </div>
        {entries.length === 0 ? (
          <EmptyState title={t("clNone")} />
        ) : (
          days.map((d) => (
            <Card key={d}>
              <p className="mb-2 text-sm font-semibold text-muted">{fmtDate(parseDateInput(d), lang)}</p>
              <ul className="divide-y divide-line">
                {entries
                  .filter((e) => day(e.at) === d)
                  .map((e) => {
                    const run = e.checklistId ? ckRuns.find((r) => r.checklistId === e.checklistId && r.period.getTime() === e.period?.getTime()) : null;
                    const ck = e.checklistId ? checklists.find((c) => c.id === e.checklistId) : null;
                    const ticks = Object.values((run?.tickedAt as Record<string, string> | null) ?? {}).sort();
                    const doneN = ck && run ? ck.items.filter((i) => run.doneItems.includes(i)).length : null;
                    const thumb = e.photos[0] ? `/maintenance/photo/${e.photos[0].id}` : e.expenseId && withBill.has(e.expenseId) ? `/expenses/${e.expenseId}/bill` : null;
                    const job = e.jobId ? jobs.find((j) => j.id === e.jobId) : null;
                    return (
                      <li key={e.id} className="flex gap-3 py-3" data-testid="care-entry">
                        <div className="flex shrink-0 gap-1">
                          {thumb ? (
                            <PhotoThumb src={thumb} alt={e.title} className="h-14 w-14" />
                          ) : (
                            <span className="grid h-14 w-14 place-items-center rounded-lg bg-canvas text-center text-[10px] leading-tight text-muted">{t("clNoPhotoShort")}</span>
                          )}
                          {e.photos.slice(1, 3).map((p) => (
                            <PhotoThumb key={p.id} src={`/maintenance/photo/${p.id}`} alt={e.title} className="h-14 w-14" />
                          ))}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="font-semibold text-brand-900">
                            {e.title}
                            {doneN !== null && ck ? ` · ${t("ckProgress", { done: doneN, total: ck.items.length })}` : ""}
                            {e.amount ? ` · ${rupees(e.amount)}` : ""}
                          </p>
                          <p className="text-sm text-muted">
                            {ticks.length > 1 && time(new Date(ticks[0])) !== time(new Date(ticks[ticks.length - 1])) ? `${time(new Date(ticks[0]))} – ${time(new Date(ticks[ticks.length - 1]))}` : time(e.at)} · {e.byName} · {e.source === "WHATSAPP" ? "WhatsApp" : t("clPortal")}
                            {e.kind === "SERVICE" && job ? ` · ${t("jobNext", { date: fmtDate(job.nextDue, lang) })}` : ""}
                            {e.vendor ? ` · ${e.vendor}` : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge>{t(`clKind_${e.kind}` as MsgKey)}</Badge>
                            {e.proof === "BILL" && <Badge tone="green">{t("clProofBill")}</Badge>}
                            {e.proof === "PHOTO" && <Badge tone="green">{t("clProofPhoto")}</Badge>}
                            {e.proof === "TAP" && <Badge tone="amber">{t("clProofTap")}</Badge>}
                            {e.billState === "NEEDED" && <Badge tone="amber">{t("clNoBillAsked", { n: e.billAsks })}</Badge>}
                            {e.billState === "NOT_GIVEN" && <Badge tone="red">{t("clNoBillGiven")}</Badge>}
                            {e.billState === "OK" && <Badge>{t("clNoBillOk")}</Badge>}
                            {e.reusedPhoto && <Badge tone="red">{t("clReused")}</Badge>}
                            {e.photoAsked && <Badge tone="amber">{t("clPhotoAsked")}</Badge>}
                            {e.kind === "PROBLEM" && e.complaintId && (
                              <Link href="/complaints" className="text-xs font-semibold text-brand-600 underline">{t("clInComplaints")}</Link>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {(e.billState === "NEEDED" || e.billState === "NOT_GIVEN") && <AddBillButton entryId={e.id} />}
                            {isOwner && (e.billState === "NEEDED" || e.billState === "NOT_GIVEN") && <ActionButton action={okWithoutBill.bind(null, e.id)} label={t("clOkNoBill")} />}
                            {isOwner && e.proof === "TAP" && e.staffId && !e.photoAsked && <ActionButton action={askForPhoto.bind(null, e.id)} label={t("clAskPhoto")} />}
                            {isOwner && (
                              <SheetButton label={t("clChangeType")} title={t("clChangeType")} className="btn-secondary btn-sm" wide>
                                <div>
                                  <ActionForm action={changeCareEntry.bind(null, e.id)} submitLabel={t("save")}>
                                    <CareFields
                                      options={careOptions}
                                      hasPhoto={e.photos.length > 0}
                                      initial={{ kind: e.kind, jobId: e.jobId ?? undefined, checklistId: e.checklistId ?? undefined, assetId: e.assetId ?? undefined, amount: e.amount, vendor: e.vendor, title: e.title, isBill: e.proof === "BILL" }}
                                    />
                                  </ActionForm>
                                  <div className="mt-2">
                                    <ActionButton action={deleteCareEntry.bind(null, e.id)} label={t("delete")} className="btn-danger btn-sm" confirm={t("clDeleteConfirm")} />
                                  </div>
                                </div>
                              </SheetButton>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </Card>
          ))
        )}
        {isOwner && (
          <Card>
            <p className="mb-2 font-semibold text-brand-900">{t("clPrefsTitle")}</p>
            <ActionForm action={setCarePrefs} submitLabel={t("save")}>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="careMorning" className="h-5 w-5" defaultChecked={prefs?.careMorning ?? true} />
                {t("clPrefMorning")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="careReport" className="h-5 w-5" defaultChecked={prefs?.careReport ?? true} />
                {t("clPrefReport")}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="liveAlerts" className="h-5 w-5" defaultChecked={prefs?.liveAlerts ?? true} />
                {t("mnPrefLive")}
              </label>
            </ActionForm>
          </Card>
        )}
      </div>
    );
  }
}
