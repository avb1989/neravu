import Link from "next/link";
import { waBillNumber } from "@/lib/whatsapp";
import { PhotoThumb } from "@/components/photo-lightbox";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { monthRange, periodKey, toDateInput, today } from "@/lib/dates";
import { EXPENSE_GROUPS, addedByText, canonicalCategory, categoryText, fmtDate, rupees } from "@/lib/format";
import { ActionForm } from "@/components/action-form";
import { ExpenseForm } from "@/components/expense-form-lazy";
import { scanEnabled } from "@/lib/receipt-ai";
import { getT } from "@/lib/i18n/server";
import { Badge } from "@/components/ui";
import { MonthPicker } from "@/components/month-picker";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { SheetButton } from "@/components/sheet";
import { deleteExpense } from "@/app/actions/expenses";
import { FilterChips } from "@/components/filter-chips";
import { owedInvoiceShares, periodLines } from "@/lib/money";

type ExpFilter = "all" | "dup" | "nobill" | "wa" | "staff";
const EXP_FILTERS: ExpFilter[] = ["all", "dup", "nobill", "wa", "staff"];

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; f?: string; c?: string; v?: string }>;
}) {
  const sp = await searchParams;
  const { owner, role, staff } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const month = sp.month && monthRange(sp.month) ? sp.month : periodKey(today());
  const range = monthRange(month)!;
  const [monthList, properties] = await Promise.all([
    db.expense.findMany({
      // A caretaker sees only the bills they added, never the PG's spending.
      where: { ownerId: owner.id, spentOn: { gte: range.start, lt: range.end }, ...(isOwner ? {} : { addedByStaffId: staff?.id ?? "-" }) },
      include: { property: true, items: { orderBy: { id: "asc" } }, receipt: { select: { expenseId: true } } },
      orderBy: [{ spentOn: "desc" }, { createdAt: "desc" }],
    }),
    db.property.findMany({ where: { ownerId: owner.id }, orderBy: { name: "asc" } }),
  ]);
  // "For this month": the month by what it is FOR (a bill counts in the months of its billing period, paid or not), owner only.
  const byPeriod = isOwner && sp.v === "period";
  const lines = byPeriod ? (await periodLines(owner.id, range)).sort((a, b) => b.share - a.share) : [];
  // In the "paid in this month" list, unpaid bills for the month are not rows (nothing was paid), so say they exist and where to see them.
  const owedHere = isOwner && !byPeriod ? (await owedInvoiceShares(owner.id, range.start, range.end, null)).reduce((n, x) => n + x.share, 0) : 0;
  const linesTotal = lines.reduce((n, l) => n + l.share, 0);
  const owedTotal = lines.filter((l) => !l.paid).reduce((n, l) => n + l.share, 0);
  // The month's total and the category bars always show the whole month. The buttons and a tapped category narrow the list below.
  const total = monthList.reduce((s, e) => s + e.amount, 0);
  const byCat = new Map<string, number>();
  for (const e of monthList) byCat.set(canonicalCategory(e.category), (byCat.get(canonicalCategory(e.category)) ?? 0) + e.amount);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  // Opens on All, unless the link or the owner picked one. Nothing is remembered from the last visit.
  const asked = sp.f as ExpFilter;
  const filter: ExpFilter = EXP_FILTERS.includes(asked) && (asked !== "staff" || isOwner) ? asked : "all";
  const cat = sp.c && byCat.has(sp.c) ? sp.c : null;
  const matches = (f: ExpFilter) => (e: (typeof monthList)[number]) =>
    f === "dup" ? e.mayBeDuplicate : f === "nobill" ? !e.receipt : f === "wa" ? e.source === "WHATSAPP" : f === "staff" ? !!e.addedByStaffId : true;
  const expenses = monthList.filter(matches(filter)).filter((e) => !cat || canonicalCategory(e.category) === cat);
  const hrefFor = (f: ExpFilter, c: string | null) => `/expenses?month=${month}${f !== "all" ? `&f=${f}` : ""}${c ? `&c=${encodeURIComponent(c)}` : ""}`;
  const chips = [
    { key: "all", label: t("ptAll"), n: null, href: hrefFor("all", cat), on: filter === "all" },
    { key: "dup", label: t("dupBadge"), n: monthList.filter(matches("dup")).length, href: hrefFor("dup", cat), on: filter === "dup" },
    { key: "nobill", label: t("exfNoBill"), n: monthList.filter(matches("nobill")).length, href: hrefFor("nobill", cat), on: filter === "nobill" },
    { key: "wa", label: t("waBadge"), n: monthList.filter(matches("wa")).length, href: hrefFor("wa", cat), on: filter === "wa" },
    ...(isOwner ? [{ key: "staff", label: t("exfStaff"), n: monthList.filter(matches("staff")).length, href: hrefFor("staff", cat), on: filter === "staff" }] : []),
  ];

  const viewHref = (v: "paid" | "period") => `/expenses?month=${month}${v === "period" ? "&v=period" : ""}`;
  const viewSwitch = isOwner ? (
    <div className="flex flex-wrap gap-2" data-testid="expense-view-switch">
      <Link href={viewHref("paid")} aria-current={!byPeriod ? "page" : undefined} className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold ${!byPeriod ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`}>{t("expViewPaid")}</Link>
      <Link href={viewHref("period")} aria-current={byPeriod ? "page" : undefined} className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-semibold ${byPeriod ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink"}`} data-testid="view-period">{t("expViewFor")}</Link>
    </div>
  ) : null;
  const periodText = (l: (typeof lines)[number]) => (l.periodStart && l.periodEnd ? `${fmtDate(l.periodStart, lang)} – ${fmtDate(l.periodEnd, lang)}` : null);
  const periodView = (
    <div className="space-y-4" data-testid="period-view">
      <div className="card p-4">
        <p className="text-xs text-muted uppercase">{t("expForTotal")}</p>
        <p className="text-2xl font-bold text-brand-900" data-testid="period-total">{rupees(linesTotal)}</p>
        <p className="mt-1 text-sm text-muted">{t("expForSub")}</p>
        {owedTotal > 0 && <p className="mt-1 text-sm font-semibold text-marigold-700">{t("expForOwed", { amt: rupees(owedTotal) })}</p>}
      </div>
      {lines.length === 0 ? (
        <EmptyState title={t("expForNone")} />
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {lines.map((l) => (
              <li key={l.key} className="card p-3.5" data-testid="period-row">
                <div className="flex items-start justify-between gap-3">
                  {l.photo && <PhotoThumb src={l.photo} alt={t("billPhoto")} className="h-14 w-14" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-brand-900">{l.label}</p>
                    <p className="text-xs text-muted">{categoryText(t, l.category)} · {l.propertyName ?? t("allGeneral")}</p>
                    {periodText(l) && <p className="text-xs text-muted">{periodText(l)}</p>}
                    <p className="mt-1">{l.paid ? <Badge tone="green">{t("stPaid")}</Badge> : <Badge tone="amber">{t("stOwed")}</Badge>}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-base font-bold">{rupees(l.share)}</p>
                    {l.share !== l.total && <p className="text-xs text-muted">{t("expOfTotal", { amt: rupees(l.total) })}</p>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto md:block">
            <table className="table" data-testid="period-table">
              <thead>
                <tr>
                  <th className="w-16">{t("billPhoto")}</th>
                  <th>{t("colVendor")}</th>
                  <th>{t("colCategory")}</th>
                  <th>{t("colProperty")}</th>
                  <th>{t("billStart")}</th>
                  <th>{t("billEnd")}</th>
                  <th className="text-right">{t("colTotal")}</th>
                  <th>{t("colStatus")}</th>
                  <th className="sticky right-0 bg-white text-right shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{t("colThisMonth")}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key} data-testid="period-row">
                    <td>{l.photo ? <PhotoThumb src={l.photo} alt={t("billPhoto")} className="h-14 w-14" /> : <span className="text-xs text-muted">—</span>}</td>
                    <td className="max-w-[11rem] text-sm font-medium break-words text-brand-900">{l.label}</td>
                    <td className="text-sm">{categoryText(t, l.category)}</td>
                    <td className="text-sm">{l.propertyName ?? t("allGeneral")}</td>
                    <td className="text-sm whitespace-nowrap text-muted">{l.periodStart ? fmtDate(l.periodStart, lang) : l.spentOn ? fmtDate(l.spentOn, lang) : "—"}</td>
                    <td className="text-sm whitespace-nowrap text-muted">{l.periodEnd ? fmtDate(l.periodEnd, lang) : l.spentOn ? fmtDate(l.spentOn, lang) : "—"}</td>
                    <td className="text-right text-sm">{rupees(l.total)}</td>
                    <td className="text-sm">{l.paid ? <Badge tone="green">{t("stPaid")}</Badge> : <Badge tone="amber">{t("stOwed")}</Badge>}</td>
                    <td className="sticky right-0 bg-white text-right font-semibold shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{rupees(l.share)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("expensesTitle")}
        subtitle={
          isOwner && waBillNumber() ? (
            <>
              {t("expensesSub")}{" "}
              <span className="mt-1 block font-medium text-brand-700">{t("waBillsHint", { num: waBillNumber()! })}</span>
            </>
          ) : (
            t("expensesSub")
          )
        }
        actions={
          <>
            <SheetButton label={"+ " + t("addExpenseCard")} title={t("addExpenseCard")} className="btn-primary max-md:hidden" wide testid="add-expense">
          <ExpenseForm
                properties={properties.map((p) => ({ id: p.id, name: p.name }))}
                groups={EXPENSE_GROUPS.map((g) => ({ label: t(`catgrp_${g.key}`), options: g.cats.map((c) => ({ value: c, label: categoryText(t, c) })) }))}
                defaultDate={toDateInput(today())}
                scanEnabled={scanEnabled()}
                currentMonth={month}
              />
            </SheetButton>
            <MonthPicker base={byPeriod ? "/expenses?v=period" : "/expenses"} month={month} />
          </>
        }
      />
            <SheetButton label={<><span aria-hidden className="text-2xl leading-none">+</span> {t("addExpenseCard")}</>} title={t("addExpenseCard")} className="fab" wide testid="fab">
          <ExpenseForm
                properties={properties.map((p) => ({ id: p.id, name: p.name }))}
                groups={EXPENSE_GROUPS.map((g) => ({ label: t(`catgrp_${g.key}`), options: g.cats.map((c) => ({ value: c, label: categoryText(t, c) })) }))}
                defaultDate={toDateInput(today())}
                scanEnabled={scanEnabled()}
                currentMonth={month}
              />
            </SheetButton>
      <div className="space-y-4">
        <div className="space-y-4">
          {viewSwitch}
          {owedHere > 0 && (
            <Link href={`/expenses?month=${month}&v=period`} className="block rounded-xl border border-marigold-400 bg-marigold-100 px-4 py-3 text-sm text-brand-900" data-testid="owed-banner">
              <b>{t("expOwedBanner", { amt: rupees(owedHere) })}</b> <span className="font-semibold underline">{t("expOwedSee")}</span>
            </Link>
          )}
          {byPeriod && periodView}
          {!byPeriod && (
          <>
          <FilterChips chips={chips} label={t("expensesTitle")} />
          {cat && (
            <p>
              <Link href={hrefFor(filter, null)} className="inline-block rounded-full bg-marigold-100 px-3.5 py-2 text-sm font-semibold text-marigold-700" data-testid="chip-cat">
                {t("exfCat", { cat: categoryText(t, cat) })}
              </Link>
            </p>
          )}
          {isOwner && (
          <div className="card p-4">
            <p className="text-xs text-muted uppercase">{t("spentThisMonth")}</p>
            <p className="text-2xl font-bold text-brand-900">{rupees(total)}</p>
            {cats.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs text-muted">{t("exfTapCat")}</p>
                {cats.map(([c, v]) => (
                  <Link key={c} href={hrefFor(filter, c)} data-testid="cat-bar" className={`grid grid-cols-[minmax(0,6rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg text-sm sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_minmax(5rem,auto)] sm:gap-3 ${c === cat ? "bg-marigold-100/60" : ""}`}>
                    <span className="truncate text-muted">{categoryText(t, c)}</span>
                    <span className="h-2 rounded-full bg-canvas">
                      <span
                        className="block h-2 rounded-full bg-marigold-400"
                        style={{ width: `${Math.max(3, (v / total) * 100)}%` }}
                      />
                    </span>
                    <span className="text-right font-medium">{rupees(v)}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}
          {expenses.length === 0 ? (
            <EmptyState title={filter !== "all" || cat ? t("exfNone") : t("noExpenses")} body={filter !== "all" || cat ? undefined : t("noExpensesBody")} />
          ) : (
            <>
            <ul className="space-y-2 md:hidden">
              {expenses.map((e) => (
                <li key={e.id} className="card row-click p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    {e.receipt && <PhotoThumb src={`/expenses/${e.id}/bill`} alt={t("billPhoto")} className="h-14 w-14" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-brand-900">
                        <Link href={`/expenses/${e.id}`} className="row-link hover:underline">{categoryText(t, e.category)}</Link>{" "}
                        {e.mayBeDuplicate && <Badge tone="amber">{t("dupBadge")}</Badge>}{" "}
                        {e.source === "SCAN" && <Badge tone="green">{t("scannedBadge")}</Badge>}
                        {e.source === "WHATSAPP" && <Badge tone="green">{t("waBadge")}</Badge>}
                      </p>
                      <p className="text-xs text-muted">{t("addedByLine", { who: addedByText(t, e, owner.name) })}</p>
                      <p className="text-sm text-muted">
                        {fmtDate(e.spentOn, lang)} · {e.property?.name ?? t("allGeneral")}
                      </p>
                      {e.vendor && <p className="text-sm font-medium">{e.vendor}</p>}
                      {e.note && <p className="text-sm text-muted">{e.note}</p>}
                    </div>
                    <p className="shrink-0 text-base font-bold">{rupees(e.amount)}</p>
                  </div>
                  {e.items.length > 0 && (
                    <SheetButton label={e.items.length === 1 ? t("items1") : t("itemsN", { n: e.items.length })} title={e.items.length === 1 ? t("items1") : t("itemsN", { n: e.items.length })} className="text-sm font-semibold text-brand-600 underline">
                      <ul className="mt-1 space-y-0.5 text-sm text-muted">
                        {e.items.map((i) => (
                          <li key={i.id} className="flex justify-between gap-3">
                            <span>
                              {i.name}
                              {i.quantity !== 1 ? ` × ${i.quantity}` : ""}
                            </span>
                            <span>{rupees(i.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    </SheetButton>
                  )}
                  {isOwner && (
                  <div className="mt-1 text-right">
                    <ActionForm
                      action={deleteExpense.bind(null, e.id)}
                      submitLabel={t("delete")}
                      submitClassName="min-h-9 px-2 text-sm text-muted hover:text-red-700 hover:underline"
                      className="inline"
                      confirm={t("deleteExpenseConfirm")}
                    />
                  </div>
                  )}
                </li>
              ))}
            </ul>
            <div className="card hidden overflow-x-auto md:block">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-16">{t("billPhoto")}</th>
                    <th>{t("date")}</th>
                    <th>{t("colCategory")}</th>
                    <th>{t("colVendor")}</th>
                    <th>{t("note")}</th>
                    <th>{t("colItems")}</th>
                    <th>{t("colSource")}</th>
                    <th>{t("colProperty")}</th>
                    <th>{t("colAddedBy")}</th>
                    <th className="sticky right-0 bg-white text-right shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{t("colAmount")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((e) => (
                    <tr key={e.id} className="row-click">
                      <td>{e.receipt ? <PhotoThumb src={`/expenses/${e.id}/bill`} alt={t("billPhoto")} className="h-14 w-14" /> : <span className="text-xs text-muted">—</span>}</td>
                      <td className="text-sm whitespace-nowrap text-muted">{fmtDate(e.spentOn, lang)}</td>
                      <td className="text-sm">
                        <Link href={`/expenses/${e.id}`} className="row-link font-medium text-brand-900 hover:underline">{categoryText(t, e.category)}</Link>
                      </td>
                      <td className="max-w-[9rem] text-sm font-medium break-words text-brand-900">{e.vendor ?? "—"}</td>
                      <td className="max-w-[9rem] text-sm break-words text-muted">{e.note ?? "—"}</td>
                      <td className="text-sm">
                        {e.items.length > 0 ? (
                          <SheetButton label={e.items.length === 1 ? t("items1") : t("itemsN", { n: e.items.length })} title={e.items.length === 1 ? t("items1") : t("itemsN", { n: e.items.length })} className="text-sm font-semibold text-brand-600 underline">
                            <ul className="mt-1 space-y-0.5 text-xs text-muted">
                              {e.items.map((i) => (
                                <li key={i.id} className="flex justify-between gap-3">
                                  <span>
                                    {i.name}
                                    {i.quantity !== 1 ? ` × ${i.quantity}` : ""}
                                  </span>
                                  <span>{rupees(i.amount)}</span>
                                </li>
                              ))}
                            </ul>
                          </SheetButton>
                        ) : <span className="text-muted">—</span>}
                      </td>
                      <td className="text-sm">
                        {e.mayBeDuplicate && <Badge tone="amber">{t("dupBadge")}</Badge>}{" "}
                        {e.source === "SCAN" && <Badge tone="green">{t("scannedBadge")}</Badge>}
                        {e.source === "WHATSAPP" && <Badge tone="green">{t("waBadge")}</Badge>}
                        {!e.mayBeDuplicate && e.source !== "SCAN" && e.source !== "WHATSAPP" && <span className="text-muted">—</span>}
                      </td>
                      <td className="text-sm">{e.property?.name ?? t("allGeneral")}</td>
                      <td className="text-sm">{addedByText(t, e, owner.name)}</td>
                      <td className="sticky right-0 bg-white text-right font-semibold shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{rupees(e.amount)}</td>
                      <td className="text-right">
                        {isOwner && (
                        <ActionForm
                          action={deleteExpense.bind(null, e.id)}
                          submitLabel={t("delete")}
                          submitClassName="text-xs text-muted hover:text-red-700 hover:underline"
                          className="inline"
                          confirm={t("deleteExpenseConfirm")}
                        />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          </>
          )}
        </div>
      </div>
    </>
  );
}
