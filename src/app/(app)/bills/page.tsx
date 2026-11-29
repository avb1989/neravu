import { requireCap } from "@/lib/auth";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { addDays, toDateInput, today } from "@/lib/dates";
import { categoryText, fmtDate, rupees, EXPENSE_CATEGORIES } from "@/lib/format";
import { dueState } from "@/lib/bills";
import { ActionForm } from "@/components/action-form";
import { BillForm } from "@/components/bill-form";
import { BillPhotoAdd } from "@/components/bill-photo-add";
import { ViewerLink } from "@/components/photo-lightbox";
import { SheetButton } from "@/components/sheet";
import { Card, EmptyState, Field, PageHeader, Tile } from "@/components/ui";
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
    db.bill.findMany({ where: { ownerId: owner.id }, orderBy: [{ nextDue: "asc" }, { name: "asc" }], include: { property: { select: { name: true } }, docs: { select: { id: true, mime: true }, orderBy: { createdAt: "desc" }, take: 1 } } }),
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

  const row = (b: (typeof bills)[number], opts: { days?: number; tone?: "late" | "soon" | "plain"; mode: "active" | "paused" | "done" }) => (
    <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5" data-testid="bill-row">
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-semibold text-brand-900">{b.name}</p>
        <p className="text-xs text-muted">
          {b.property?.name ?? t("billPropAll")} · {t(`billEvery${b.everyMonths}` as MsgKey)}
          {b.lastPaidOn ? ` · ${t("billLastPaid", { date: fmtDate(b.lastPaidOn, lang) })}` : ""}
        </p>
        {b.docs[0] && (
          <ViewerLink src={`/bills/doc/${b.docs[0].id}`} alt={b.name} kind={b.docs[0].mime === "application/pdf" ? "pdf" : "image"} label={t("billViewDoc")} className="mt-0.5 text-xs font-semibold text-brand-700 underline" testid="bill-doc-link" />
        )}
      </div>
      <div className="text-right">
        <p className="font-bold text-brand-900">{b.amount ? rupees(b.amount) : <span className="text-xs font-normal text-muted">{t("billNoAmount")}</span>}</p>
        {opts.mode === "active" && opts.days !== undefined && (
          <p className={`text-xs font-semibold ${opts.tone === "late" ? "text-red-700" : opts.tone === "soon" ? "text-amber-700" : "text-muted"}`}>
            {fmtDate(b.nextDue, lang)} · {dueText(opts.days)}
          </p>
        )}
      </div>
      <div className="flex w-full gap-2 sm:w-auto">
        {opts.mode === "active" && (
          <SheetButton label={t("billPay")} title={t("billPayTitle", { name: b.name })} className="btn-primary btn-sm grow sm:grow-0" testid="bill-pay">
            <ActionForm action={payBill.bind(null, b.id)} submitLabel={t("billPay")}>
              <p className="text-sm text-muted">{t("billMarkNote")}</p>
              <Field label={t("billAmount")}>
                <input className="input" name="amount" inputMode="numeric" required defaultValue={b.amount || ""} data-testid="pay-amount" />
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
        {opts.mode === "paused" && (
          <form action={setBillPaused.bind(null, b.id, false)} className="grow sm:grow-0">
            <button className="btn-secondary btn-sm w-full">{t("billResume")}</button>
          </form>
        )}
        <SheetButton label={t("edit")} title={t("billEdit")} className="btn-secondary btn-sm grow sm:grow-0" testid="bill-edit">
          <BillForm
            action={saveBill.bind(null, b.id)}
            isNew={false}
            properties={properties}
            categoryLabels={categoryLabels}
            defaults={{ name: b.name, category: b.category, everyMonths: b.everyMonths, amount: b.amount, nextDue: toDateInput(b.nextDue), remindDays: b.remindDays, propertyId: b.propertyId ?? "", note: b.note ?? "" }}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {opts.mode === "active" && (
              <form action={setBillPaused.bind(null, b.id, true)}>
                <button className="btn-secondary btn-sm">{t("billPause")}</button>
              </form>
            )}
            <ActionForm action={deleteBill.bind(null, b.id)} submitLabel={t("billDelete")} submitClassName="btn-danger btn-sm" confirm={t("billDeleteConfirm")} />
          </div>
        </SheetButton>
      </div>
    </li>
  );

  const group = (title: string, tone: "red" | "amber" | "plain", rows: ReturnType<typeof row>[], testid: string) =>
    rows.length ? (
      <Card key={testid} title={<span className={tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : ""}>{title}</span>} padded={false}>
        <ul className="divide-y divide-line" data-testid={testid}>{rows}</ul>
      </Card>
    ) : null;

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
          {group(t("billGOverdue"), "red", late.map((x) => row(x.b, { days: x.days, tone: "late", mode: "active" })), "bills-late")}
          {group(t("billGSoon"), "amber", soon.map((x) => row(x.b, { days: x.days, tone: "soon", mode: "active" })), "bills-soon")}
          {group(t("billGLater"), "plain", later.map((x) => row(x.b, { days: x.days, tone: "plain", mode: "active" })), "bills-later")}
          {group(t("billGPaused"), "plain", paused.map((b) => row(b, { mode: "paused" })), "bills-paused")}
          {group(t("billGDone"), "plain", done.map((b) => row(b, { mode: "done" })), "bills-done")}
        </div>
      )}
    </>
  );
}
