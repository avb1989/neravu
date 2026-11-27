import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, rupees } from "@/lib/format";
import { reminderLink } from "@/lib/wa-links";
import { tenantBalances } from "@/lib/ledger";
import { payTokens } from "@/lib/paylink";
import { payLinksOn } from "@/lib/pay-mode";
import { appOrigin } from "@/lib/url";
import { getT } from "@/lib/i18n/server";
import { asLang, type Lang, type TFn } from "@/lib/i18n";
import { taskBoard, type TaskRow } from "@/lib/tasks";
import { hoursLate, taskState } from "@/lib/tasks-rules";
import { QuickCollect } from "@/components/quick-collect";
import { Glyph } from "@/components/icons";
import { RemindNow, SkipTask, TaskMore } from "@/components/task-actions";

const ICON: Record<string, string> = { REMIND: "coin", CLEAN: "broom", SERVICE: "wrench", BILL: "receipt", DEPOSIT: "key", COMPLAINT: "alertchat", LEAD: "phone", CASH: "cash", MOVEOUT: "door", CONFIRM: "bank", BANK: "bank", JOINER: "user", NOTICE: "door" };
type P = Record<string, string | number | boolean>;
const time = (d: Date, lang: Lang) => d.toLocaleTimeString(lang === "en" ? "en-IN" : `${lang}-IN`, { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

type Owner = { id: string; businessName: string | null; name: string; paymentMode: string; upiId: string | null; razorpayEnabled: boolean };

/**
 * The first thing on the dashboard: today's jobs, in the order to do them. Neravu makes the list, and closes each
 * job itself when it sees the evidence, so nobody ticks anything. The owner gets the result every evening.
 */
export async function TaskBoard({ owner, isOwner, finance = false }: { owner: Owner; isOwner: boolean; finance?: boolean }) {
  const { t, lang } = await getT();
  const now = new Date();
  const { open, skipped, done, summary } = await taskBoard(owner.id, undefined, now, { staff: !isOwner, finance });
  const remindIds = open.filter((x) => x.kind === "REMIND" && x.ref).map((x) => x.ref!);
  const [tenants, balances, tokens, origin] = await Promise.all([
    remindIds.length ? db.tenant.findMany({ where: { ownerId: owner.id, id: { in: remindIds } }, select: { id: true, name: true, phone: true, language: true, property: { select: { name: true } } } }) : [],
    remindIds.length ? tenantBalances(owner.id) : new Map(),
    remindIds.length && payLinksOn(owner) ? payTokens(owner.id, remindIds) : new Map<string, string>(),
    appOrigin(),
  ]);

  const title = (x: TaskRow) => {
    const p = (x.params ?? {}) as P;
    return t(`tk_${x.kind}` as Parameters<TFn>[0], { ...p, amt: rupees(Number(p.amt ?? 0)), days: Number(p.days ?? 0), date: p.date ? fmtDate(new Date(String(p.date)), lang) : "" } as Record<string, string | number>);
  };
  const href = (x: TaskRow): string | null => {
    const p = (x.params ?? {}) as P;
    switch (x.kind) {
      case "REMIND": return `/tenants/${x.ref}`;
      case "CLEAN": return "/maintenance";
      case "SERVICE": return `/maintenance/thing/${x.ref}`;
      case "BILL": return "/maintenance";
      case "DEPOSIT": return `/tenants/${p.tenantId}/settlement`;
      case "COMPLAINT": return "/complaints";
      case "LEAD": return "/leads";
      case "CASH": return isOwner ? "/money/caretaker" : null;
      case "MOVEOUT": return `/tenants/${x.ref}/settlement`;
      case "CONFIRM": return "/payments?f=wait";
      case "BANK": return "/payments/bank-check";
      case "BILLDUE": return "/bills";
      case "JOINER": return "/tenants/joining";
      case "NOTICE": return "/dashboard?v=today";
      default: return null;
    }
  };
  const detail = (x: TaskRow): string => {
    const p = (x.params ?? {}) as P;
    if (x.kind === "CLEAN") return `${t("tkTicked", { a: Number(p.ticked), b: Number(p.total) })}${p.photo ? "" : ` · ${t("tkPhotoNeeded")}`}`;
    if (x.kind === "BILL" && p.vendor) return String(p.vendor);
    return "";
  };

  const Actions = ({ x, big, compact = false }: { x: TaskRow; big: boolean; compact?: boolean }) => {
    const h = href(x);
    if (x.kind === "REMIND") {
      const tn = tenants.find((y) => y.id === x.ref);
      const b = balances.get(x.ref ?? "");
      if (!tn || !b) return null;
      const link = reminderLink({ phone: tn.phone, tenantName: tn.name, amount: b.outstanding, propertyName: owner.businessName ?? tn.property.name, since: b.oldestUnpaid, lang: asLang(tn.language ?? lang), payUrl: tokens.get(tn.id) ? `${origin}/pay/${tokens.get(tn.id)}` : undefined });
      return (
        <div className="flex flex-wrap items-center gap-2">
          <RemindNow tenantId={tn.id} href={link} big={big} />
          {compact ? (
            <TaskMore id={x.id} title={title(x)}>
              <p className="mb-2 text-sm text-muted">{t("tkPaidHint")}</p>
              <QuickCollect tenantId={tn.id} name={tn.name} amount={rupees(b.outstanding)} />
            </TaskMore>
          ) : (
            <QuickCollect tenantId={tn.id} name={tn.name} amount={rupees(b.outstanding)} />
          )}
        </div>
      );
    }
    if (x.kind === "CASH") return <p className="text-sm font-semibold text-marigold-700">{t("tkWaitOwner")}</p>;
    return h ? (
      <Link href={h} className={big ? "btn-primary" : "btn-primary btn-sm"} data-testid="task-go">
        {t(`tkGo_${x.kind}` as Parameters<TFn>[0])} →
      </Link>
    ) : null;
  };

  const Late = ({ x }: { x: TaskRow }) => {
    const s = taskState(x, now);
    return (
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        {s === "late" ? <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700">{t("tkLate", { n: Math.max(1, hoursLate(x.dueAt, now)) })}</span> : <span className="text-muted">{t("tkBy", { time: time(x.dueAt, lang) })}</span>}
        {x.carried && <span className="rounded-full bg-marigold-100 px-2 py-0.5 font-semibold text-marigold-700">{t("tkCarried")}</span>}
      </span>
    );
  };

  const next = open[0];
  const rest = open.slice(1);
  return (
    <section className="mb-4 overflow-hidden rounded-2xl border-2 border-brand-600 bg-white shadow-sm sm:mb-6" data-testid="task-board" aria-label={t("tkTitle")}>
      <header className="flex items-center justify-between gap-3 bg-brand-600 px-4 py-3 text-white">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{t("tkTitle")}</h2>
          <p className="text-xs text-brand-100">{t("tkSub")}</p>
        </div>
        <div className="shrink-0 text-right" data-testid="task-progress" data-done={summary.done} data-total={summary.total}>
          <p className="text-2xl font-bold leading-none">{summary.done}/{summary.total}</p>
          <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-white/25" aria-hidden>
            <div className="h-full rounded-full bg-white" style={{ width: `${summary.pct}%` }} />
          </div>
        </div>
      </header>

      <div className="space-y-3 p-3 sm:p-4">
        {summary.total === 0 && <p className="rounded-xl bg-brand-50 px-4 py-4 text-base font-semibold text-brand-700">{t("tkNone")}</p>}
        {summary.total > 0 && open.length === 0 && <p className="rounded-xl bg-brand-50 px-4 py-4 text-base font-semibold text-brand-700" data-testid="task-all-done">✓ {t("tkAllDone")}</p>}

        {next && (
          <div className={`rounded-2xl border-2 p-4 ${taskState(next, now) === "late" ? "border-red-300 bg-red-50" : "border-marigold-400 bg-marigold-100/50"}`} data-testid="task-next">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{t("tkNext")}</p>
            <div className="flex items-start gap-3">
              <span className="text-brand-700"><Glyph g={ICON[next.kind] ?? "clock"} className="h-9 w-9" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold text-brand-900">{title(next)}</p>
                {detail(next) && <p className="text-sm text-muted">{detail(next)}</p>}
                <Late x={next} />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <Actions x={next} big compact />
              {next.kind !== "REMIND" && <SkipTask id={next.id} title={title(next)} />}
            </div>
          </div>
        )}

        {rest.length > 0 && (
          <ul className="divide-y divide-line rounded-xl border border-line" data-testid="task-open">
            {rest.map((x) => {
              const h = href(x);
              return (
                <li key={x.id} className="row-click flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3" data-testid="task-row" data-kind={x.kind}>
                  <span className="text-brand-700"><Glyph g={ICON[x.kind] ?? "clock"} className="h-6 w-6" /></span>
                  <div className="min-w-0 flex-1 basis-48">
                    {h && x.kind !== "REMIND" ? (
                      <Link href={h} className="row-link text-base font-semibold text-brand-900">{title(x)}</Link>
                    ) : (
                      <p className="text-base font-semibold text-brand-900">{title(x)}</p>
                    )}
                    {detail(x) && <p className="text-xs text-muted">{detail(x)}</p>}
                    <Late x={x} />
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <Actions x={x} big={false} compact />
                    {x.kind !== "REMIND" && <SkipTask id={x.id} title={title(x)} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {skipped.length > 0 && (
          <div data-testid="task-skipped">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{t("tkSkippedTitle")}</p>
            <ul className="space-y-1 text-sm">
              {skipped.map((x) => (
                <li key={x.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-canvas px-3 py-2">
                  <span className="inline-flex items-center gap-1.5"><Glyph g={ICON[x.kind] ?? "clock"} className="h-4 w-4" /> {title(x)}</span>
                  <span className="text-muted">{t(`tkReason_${x.skipReason}` as Parameters<TFn>[0])}{x.skipNote ? `: ${x.skipNote}` : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {done.length > 0 && (
          <div data-testid="task-done">
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{t("tkDoneTitle")}</p>
            <ul className="space-y-1 text-sm">
              {done.map((x) => (
                <li key={x.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-brand-50 px-3 py-2 text-brand-900">
                  <span>✓ {title(x)}</span>
                  <span className="text-xs text-muted">
                    {x.doneAt ? time(x.doneAt, lang) : ""}
                    {x.doneBy ? ` · ${x.doneBy}` : ""}
                    {x.doneAt && x.doneAt > x.dueAt ? ` · ${t("tkDoneLate")}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-muted">
          {t("tkFoot")}
          {isOwner && (
            <>
              {" "}
              <Link href="/tasks" className="font-semibold text-brand-600 underline">{t("tkHistory")}</Link>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
