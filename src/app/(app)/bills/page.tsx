import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { addDays, toDateInput, today } from "@/lib/dates";
import { categoryText, fmtDate, rupees, EXPENSE_CATEGORIES } from "@/lib/format";
import { dueState } from "@/lib/bills";
import { ActionForm } from "@/components/action-form";
import { BillForm } from "@/components/bill-form";
import { BillPhotoAdd } from "@/components/bill-photo-add";
import { PhotoThumb, ViewerLink } from "@/components/photo-lightbox";
import { SheetButton } from "@/components/sheet";
import { Badge, EmptyState, Field, PageHeader, Tile } from "@/components/ui";
import { deleteBill, payBill, saveBill, setBillPaused } from "@/app/actions/bills";
import type { MsgKey } from "@/lib/i18n/messages";

export const metadata = { title: "Bills and renewals" };
export const dynamic = "force-dynamic";

/** What the PG pays again and again: electricity every month, a licence every year. Mark one paid and it becomes an expense and moves to its next date. */
export default async function BillsPage() {
  const owner = await requireCap("expenses.manage");
  const { t, lang } = await getT();
  const asOf = today();
  const [bills, properties] = await Promise.all([
    db.bill.findMany({ where: { ownerId: owner.id }, orderBy: [{ nextDue: "asc" }, { name: "asc" }], include: { property: { select: { name: true } }, docs: { select: { id: true, mime: true }, orderBy: { createdAt: "desc" }, take: 1 }, invoices: { where: { expenseId: null }, orderBy: { periodStart: "asc" }, take: 1, select: { amount: true, periodStart: true, periodEnd: true } } } }),
    db.property.findMany({ where: { ownerId: owner.id }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
  ]);
  const categoryLabels = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, categoryText(t, c)]));
  const active = bills.filter((b) => b.status === "ACTIVE").map((b) => ({ b, ...dueState(b.nextDue, asOf) }));
  const late = active.filter((x) => x.state === "OVERDUE");
  const soon = active.filter((x) => x.state === "TODAY" || x.state === "SOON");
  const later = active.filter((x) => x.state === "LATER");
  const paused = bills.filter((b) => b.status === "PAUSED");
  const done = bills.filter((b) => b.status === "DONE");
  const sum = (xs: { b: { amount: number } }[]) => xs.reduce((s, x) => s + x.b.amount, 0);
  const blank = { name: "", category: "Other", everyMonths: 1, amount: 0, nextDue: toDateInput(asOf), remindDays: 7, propertyId: "", note: "" };

  const dueText = (days: number) => (days < 0 ? t("billLate", { n: -days }) : days === 0 ? t("billToday") : t("billInDays", { n: days }));
  type Row = (typeof bills)[number];
  const period = (b: Row) => (b.periodStart && b.periodEnd ? `${fmtDate(b.periodStart, lang)} – ${fmtDate(b.periodEnd, lang)}` : null);

  // The rows in one list, like the expenses: what is due first (late ones on top), then paused, then finished.
  const ordered: { b: Row; mode: "active" | "paused" | "done"; days?: number; state?: string }[] = [
    ...active.map((x) => ({ b: x.b, mode: "active" as const, days: x.days, state: x.state })),
    ...paused.map((b) => ({ b, mode: "paused" as const })),
    ...done.map((b) => ({ b, mode: "done" as const })),
  ];

  const status = (r: (typeof ordered)[number]) =>
    r.mode === "active" ? (
      <Badge tone={r.state === "OVERDUE" ? "red" : r.state === "TODAY" || r.state === "SOON" ? "amber" : "gray"}>{dueText(r.days ?? 0)}</Badge>
    ) : r.mode === "paused" ? (
      <Badge tone="gray">{t("billGPaused")}</Badge>
    ) : (
      <Badge tone="green">{t("billGDone")}</Badge>
    );

  /** The bill's picture: a small photo that opens full size, or a link for a PDF. */
  const doc = (b: Row) => {
    const d = b.docs[0];
    if (!d) return <span className="text-xs text-muted">—</span>;
    return d.mime === "application/pdf" ? (
      <ViewerLink src={`/bills/doc/${d.id}`} alt={b.name} kind="pdf" label="PDF" className="inline-grid h-14 w-14 place-items-center rounded-lg border border-line bg-canvas text-sm font-bold text-brand-700" testid="bill-doc-link" />
    ) : (
      <PhotoThumb src={`/bills/doc/${d.id}`} alt={b.name} className="h-14 w-14" />
    );
  };

  const actions = (b: Row, mode: "active" | "paused" | "done") => (
    <div className="flex gap-2">
      {mode === "active" && (
        <SheetButton label={t("billPay")} title={t("billPayTitle", { name: b.name })} className="btn-primary btn-sm" testid="bill-pay">
          <ActionForm action={payBill.bind(null, b.id)} submitLabel={t("billPay")}>
            <p className="text-sm text-muted">{t("billMarkNote")}</p>
            {b.invoices[0] && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700" data-testid="pay-for-period">{t("billPayingFor", { from: fmtDate(b.invoices[0].periodStart, lang), to: fmtDate(b.invoices[0].periodEnd, lang) })}</p>}
            <Field label={t("billAmount")}>
              <input className="input" name="amount" inputMode="numeric" required defaultValue={b.invoices[0]?.amount || b.amount || ""} data-testid="pay-amount" />
            </Field>
            <Field label={t("billPaidOn")}>
              <input className="input" type="date" name="paidOn" defaultValue={toDateInput(asOf)} max={toDateInput(addDays(asOf, 0))} />
            </Field>
            <Field label={t("billPaidBy")}>
              <select className="input" name="paidBy" defaultValue="OTHER">
                <option value="CASH">{t("billPaidCash")}</option>
                <option value="OTHER">{t("billPaidOther")}</option>
              </select>
            </Field>
          </ActionForm>
        </SheetButton>
      )}
      {mode === "paused" && (
        <form action={setBillPaused.bind(null, b.id, false)}>
          <button className="btn-secondary btn-sm">{t("billResume")}</button>
        </form>
      )}
      <SheetButton label={t("edit")} title={t("billEdit")} className="btn-secondary btn-sm" testid="bill-edit">
        <BillForm
          action={saveBill.bind(null, b.id)}
          isNew={false}
          properties={properties}
          categoryLabels={categoryLabels}
          defaults={{ name: b.name, category: b.category, everyMonths: b.everyMonths, amount: b.amount, nextDue: toDateInput(b.nextDue), remindDays: b.remindDays, propertyId: b.propertyId ?? "", note: b.note ?? "", periodStart: b.periodStart ? toDateInput(b.periodStart) : "", periodEnd: b.periodEnd ? toDateInput(b.periodEnd) : "" }}
        />
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
          {mode === "active" && (
            <form action={setBillPaused.bind(null, b.id, true)}>
              <button className="btn-secondary btn-sm">{t("billPause")}</button>
            </form>
          )}
          <ActionForm action={deleteBill.bind(null, b.id)} submitLabel={t("billDelete")} submitClassName="btn-danger btn-sm" confirm={t("billDeleteConfirm")} />
        </div>
      </SheetButton>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("billsTitle")}
        subtitle={t("billsSub")}
        actions={
          <>
            <SheetButton label={`+ ${t("billAdd")}`} title={t("billAdd")} className="btn-primary" testid="bill-add">
              <BillForm action={saveBill.bind(null, null)} isNew properties={properties} categoryLabels={categoryLabels} defaults={blank} />
            </SheetButton>
            <SheetButton label={`📷 ${t("billFromPhoto")}`} title={t("billFromPhotoTitle")} className="btn-secondary" testid="bill-from-photo">
              <BillPhotoAdd properties={properties} categoryLabels={categoryLabels} today={toDateInput(asOf)} />
            </SheetButton>
          </>
        }
      />
      {bills.length === 0 ? (
        <EmptyState title={t("billsTitle")} body={t("billNone")} />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:max-w-md" data-testid="bill-summary">
            <Tile dense tone={late.length ? "red" : "plain"} label={t("billLateTotal")} hint={late.length === 1 ? t("billCount1") : t("billCount", { n: late.length })} value={rupees(sum(late))} />
            <Tile dense tone={soon.length ? "warn" : "plain"} label={t("billDue30")} hint={soon.length === 1 ? t("billCount1") : t("billCount", { n: soon.length })} value={rupees(sum(soon))} />
          </div>
          <ul className="space-y-2 md:hidden" data-testid="bill-cards">
            {ordered.map((r) => (
              <li key={r.b.id} className="card p-3.5" data-testid="bill-row">
                <div className="flex items-start justify-between gap-3">
                  {r.b.docs[0] && doc(r.b)}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-brand-900">{r.b.name}</p>
                    <p className="text-xs text-muted">{categoryText(t, r.b.category)} · {r.b.property?.name ?? t("billPropAll")}</p>
                    <p className="text-xs text-muted">{t(`billEvery${r.b.everyMonths}` as MsgKey)}{period(r.b) ? ` · ${period(r.b)}` : ""}</p>
                    <p className="mt-1 text-sm text-muted">{fmtDate(r.b.nextDue, lang)} {status(r)}</p>
                  </div>
                  <p className="shrink-0 text-base font-bold">{r.b.amount ? rupees(r.b.amount) : <span className="text-xs font-normal text-muted">{t("billNoAmount")}</span>}</p>
                </div>
                <div className="mt-2 flex justify-end">{actions(r.b, r.mode)}</div>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto md:block">
            <table className="table" data-testid="bill-table">
              <thead>
                <tr>
                  <th className="w-16">{t("billPhoto")}</th>
                  <th>{t("billName")}</th>
                  <th>{t("colCategory")}</th>
                  <th>{t("colProperty")}</th>
                  <th>{t("billEvery")}</th>
                  <th>{t("billStart")}</th>
                  <th>{t("billEnd")}</th>
                  <th>{t("billColDue")}</th>
                  <th className="sticky right-0 bg-white text-right shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{t("colAmount")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ordered.map((r) => (
                  <tr key={r.b.id} data-testid="bill-row">
                    <td>{doc(r.b)}</td>
                    <td className="max-w-[11rem] text-sm font-medium break-words text-brand-900">
                      {r.b.name}
                      {r.b.lastPaidOn && <span className="block text-xs font-normal text-muted">{t("billLastPaid", { date: fmtDate(r.b.lastPaidOn, lang) })}</span>}
                    </td>
                    <td className="text-sm">{categoryText(t, r.b.category)}</td>
                    <td className="text-sm">{r.b.property?.name ?? t("billPropAll")}</td>
                    <td className="text-sm whitespace-nowrap">{t(`billEvery${r.b.everyMonths}` as MsgKey)}</td>
                    <td className="text-sm whitespace-nowrap text-muted">{r.b.periodStart ? fmtDate(r.b.periodStart, lang) : "—"}</td>
                    <td className="text-sm whitespace-nowrap text-muted">{r.b.periodEnd ? fmtDate(r.b.periodEnd, lang) : "—"}</td>
                    <td className="text-sm whitespace-nowrap">
                      {fmtDate(r.b.nextDue, lang)} <span className="ml-1">{status(r)}</span>
                    </td>
                    <td className="sticky right-0 bg-white text-right font-semibold shadow-[-8px_0_8px_-8px_rgba(12,31,58,0.15)]">{r.b.amount ? rupees(r.b.amount) : <span className="text-xs font-normal text-muted">{t("billNoAmount")}</span>}</td>
                    <td className="text-right">{actions(r.b, r.mode)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
