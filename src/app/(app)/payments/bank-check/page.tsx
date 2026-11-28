import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { today, toDateInput } from "@/lib/dates";
import { fmtDate, rupees, rupeesExact } from "@/lib/format";
import { allowed } from "@/lib/permissions";
import { bankCheckRange } from "@/lib/bank-range";
import { bankWaitingWhere } from "@/lib/payment-state";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { PaymentsTabs } from "@/components/payments-tabs";
import { BankCheckPanel } from "@/components/bank-check-panel";
import { BankRunHistory, type RunView } from "@/components/bank-run-history";

export const metadata = { title: "Bank check" };

export default async function BankCheckPage() {
  const { owner, staff, roles } = await requireActor();
  const { t, lang } = await getT();
  // The bank check is for the owner and for staff whose role can do it (accountant, co-owner).
  if (staff && !allowed({ owner: false, roles }, "finance.edit")) redirect("/payments");

  const [runs, waiting, pending] = await Promise.all([
    db.bankCheckRun.findMany({ where: { ownerId: owner.id }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.payment.findMany({ where: { tenant: { ownerId: owner.id }, ...bankWaitingWhere() }, select: { paidOn: true, tenant: { select: { propertyId: true } } } }),
    db.payment.count({ where: { tenant: { ownerId: owner.id }, amount: { gt: 0 }, reconciledAt: { not: null }, receiptAt: null } }),
  ]);
  // Properties that pay into different accounts: the statement is checked for the ones the owner ticks. Shown only when some property has its own UPI ID.
  const props = await db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true, upiId: true }, orderBy: { name: "asc" } });
  const pickProps = props.some((p) => !!p.upiId) ? props.map((p) => ({ id: p.id, name: p.name, waiting: waiting.filter((w) => w.tenant.propertyId === p.id).length })) : null;
  const judged = runs.length
    ? await db.payment.findMany({
        where: { bankRunId: { in: runs.map((r) => r.id) } },
        select: { id: true, amount: true, roundingPaise: true, reference: true, bankStatus: true, bankRunId: true, tenantId: true, tenant: { select: { name: true } } },
        orderBy: [{ paidOn: "asc" }, { id: "asc" }],
      })
    : [];
  const byRun = new Map<string, typeof judged>();
  for (const p of judged) byRun.set(p.bankRunId!, [...(byRun.get(p.bankRunId!) ?? []), p]);

  const last = runs[0];
  const nextFrom = last ? new Date(last.periodTo.getTime() + 86_400_000) : null;
  const range = bankCheckRange(waiting.map((x) => x.paidOn));
  const day = today();
  const from = range?.from ?? (nextFrom && nextFrom <= day ? nextFrom : last ? day : new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1)));
  const to = range?.to ?? day;

  const views: RunView[] = runs.map((r) => {
    const ps = byRun.get(r.id) ?? [];
    const st = (s: string | null) => (s === "MATCHED" || s === "MORE" ? "ok" : s === "MISSING" || s === "SHORT" ? "bad" : "wait");
    return {
      id: r.id,
      on: fmtDate(r.createdAt, lang),
      from: fmtDate(r.periodFrom, lang),
      to: fmtDate(r.periodTo, lang),
      fileName: r.fileName,
      matched: r.matched,
      notFound: ps.length ? ps.filter((p) => st(p.bankStatus) === "bad").length : Math.max(0, r.checked - r.matched),
      outside: r.outside,
      backText: r.addedRupees > 0 ? rupees(r.addedRupees) : null,
      recorded: ps.length > 0,
      payments: ps.map((p) => ({ id: p.id, tenantId: p.tenantId, tenant: p.tenant.name, amountText: rupeesExact(p.amount * 100 + p.roundingPaise), utr: p.reference, state: st(p.bankStatus) })),
    };
  });

  return (
    <>
      <PageHeader title={t("paymentsTitle")} subtitle={t("paymentsSub")} />
      <PaymentsTabs active="bank" bankWaiting={waiting.length} />
      <div className="mx-auto max-w-3xl space-y-6">
        <BankCheckPanel
          waiting={waiting.length}
          pickProps={pickProps}
          from={toDateInput(from)}
          to={toDateInput(to)}
          fromText={fmtDate(from, lang)}
          toText={fmtDate(to, lang)}
          datesAuto={!!range}
          lastLine={last ? t("bkLast", { on: fmtDate(last.createdAt, lang), from: fmtDate(last.periodFrom, lang), to: fmtDate(last.periodTo, lang) }) : null}
          pending={pending}
        />
        <section className="space-y-3">
          <h2 className="text-base font-bold text-brand-900">{t("bkHistTitle")}</h2>
          <BankRunHistory runs={views} />
        </section>
      </div>
    </>
  );
}
