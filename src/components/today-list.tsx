import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDate, rupees } from "@/lib/format";
import { taggedRupees } from "@/lib/paycode";
import { cashWithStaff } from "@/lib/cash";
import { ladder, ownerSelect } from "@/lib/auto-reminders";
import { billCandidates } from "@/lib/monthly-bill";
import { emailEnabled } from "@/lib/email";
import { pushConfigured } from "@/lib/notify";
import { maintenanceState } from "@/lib/maintenance";
import { getT } from "@/lib/i18n/server";
import { confirmClaim, rejectClaim } from "@/app/actions/claims";
import { assignCredit, ignoreCredit } from "@/app/actions/pay-confirm";
import { acceptLeave, dismissRequest } from "@/app/actions/requests";
import { ActionButton, AssignCredit } from "@/components/today-actions";
import { SheetButton } from "@/components/sheet";
import { ScreenshotLink } from "@/components/screenshot-link";
import { PaymentConfirm } from "@/components/payment-confirm";
import { AppIcon, Glyph } from "@/components/icons";
import { WhatsAppIcon } from "@/components/icons";

type Props = { ownerId: string; isOwner: boolean; staffId: string | null; autoReminders: boolean; /** Inside another card: no frame or heading of its own */ bare?: boolean };

/**
 * Everything that needs a person today, in one list, each with one button. Neravu does the thinking;
 * a person decides and taps. Money is only ever recorded by those taps (or by a verified bank alert).
 */
export async function TodayList({ ownerId, isOwner, staffId, autoReminders, bare = false }: Props) {
  const { t, lang } = await getT();
  const ownerRow = await db.owner.findUnique({ where: { id: ownerId }, select: ownerSelect });
  const [m, depReqs, claims, waiting, credits, leaves, complaints, joining, onboarding, cash, lad, bills, tenants] = await Promise.all([
    maintenanceState(ownerId),
    // A tenant asked for the deposit back: the owner and the caretaker both see it and either can pay it.
    db.tenantRequest.findMany({ where: { ownerId, kind: "DEPOSIT", status: "PENDING" }, include: { tenant: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    isOwner ? db.paymentClaim.findMany({ where: { ownerId, status: "PENDING" }, include: { tenant: { select: { name: true } } }, orderBy: { createdAt: "asc" } }) : [],
    // Payments a tenant already sent (a screenshot on My PG or WhatsApp, or UPI someone noted down) that the owner has not checked yet.
    isOwner
      ? db.payment.findMany({
          where: { tenant: { ownerId }, amount: { gt: 0 }, reconciledAt: null, method: { not: "CASH" } },
          include: { tenant: { select: { name: true } }, screenshot: { select: { id: true, verdict: true, bankChecked: true } } },
          orderBy: { createdAt: "asc" },
          take: 50,
        })
      : [],
    isOwner ? db.bankCredit.findMany({ where: { ownerId, status: "UNMATCHED" }, orderBy: { createdAt: "asc" }, take: 20 }) : [],
    isOwner ? db.tenantRequest.findMany({ where: { ownerId, status: "PENDING", kind: "NOTICE" }, include: { tenant: { select: { name: true } } } }) : [],
    db.complaint.count({ where: { ownerId, status: { not: "CLOSED" } } }),
    isOwner ? db.joinRequest.count({ where: { ownerId, status: "PENDING", existing: false } }) : 0,
    isOwner ? db.joinRequest.count({ where: { ownerId, status: "PENDING", existing: true } }) : 0,
    cashWithStaff(ownerId, isOwner ? undefined : (staffId ?? "-")),
    ownerRow ? ladder(ownerRow) : { items: [], calls: [] },
    billCandidates(ownerId),
    isOwner ? db.tenant.findMany({ where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true, name: true }, orderBy: { name: "asc" } }) : [],
  ]);
  const claimProofs = claims.length ? await db.paymentProof.findMany({ where: { claimId: { in: claims.map((c) => c.id) } }, select: { id: true, claimId: true, verdict: true, bankChecked: true, reasons: true } }) : [];
  // Maintenance: one line, with what needs attention there (the page itself has the detail).
  const mParts = [
    m.problems.length ? t("tdProblems", { n: m.problems.length }) : null,
    m.due.length ? t("tdDue", { n: m.due.length }) : null,
    m.ckTotal && m.ckDone < m.ckTotal ? t("tdCleaning", { done: m.ckDone, total: m.ckTotal }) : null,
    isOwner && m.renew.length ? t("tdRenew", { n: m.renew.length }) : null,
  ].filter((x): x is string => !!x);
  // With automatic reminders on (email or phone alerts), they go out by themselves; otherwise they wait here for a tap.
  const autoOn = autoReminders && (emailEnabled() || (await pushConfigured()));
  const remind = autoOn ? [] : lad.items.filter((i) => i.kind === "OVERDUE");
  const cashTotal = cash.reduce((n, c) => n + c.amount, 0);
  const billIds = new Set(bills.map((b) => b.id));
  const remindOnly = remind.filter((r) => !billIds.has(r.tenantId));
  const count = (mParts.length ? 1 : 0) + claims.length + waiting.length + credits.length + leaves.length + depReqs.length + (complaints ? 1 : 0) + (joining ? 1 : 0) + (onboarding ? 1 : 0) + (cashTotal ? 1 : 0) + bills.length + remindOnly.length + lad.calls.length;

  const Row = ({ children }: { children: React.ReactNode }) => <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">{children}</li>;
  const cardCls = (warm: boolean) => `card flex w-full flex-col items-start gap-1 p-3.5 text-left transition hover:shadow-sm active:scale-[0.99] ${warm ? "border-marigold-400/50 bg-marigold-100/70" : "bg-white"}`;
  const Num = ({ n, icon, label }: { n: number | string; icon: string; label: string }) => (
    <>
      <span className="text-brand-700"><Glyph g={icon} className="h-6 w-6" /></span>
      <span className="text-2xl font-bold tracking-tight text-brand-900">{n}</span>
      <span className="text-sm font-semibold text-brand-900">{label}</span>
    </>
  );
  /** A tile with a count; tapping it opens a sheet with the items and their buttons. */
  const Group = ({ id, n, icon, label, warm = true, children }: { id: string; n: number; icon: string; label: string; warm?: boolean; children: React.ReactNode }) =>
    n > 0 ? (
      <SheetButton label={<Num n={n} icon={icon} label={label} />} title={label} className={cardCls(warm)} testid={`today-${id}`}>
        <ul className="-mx-4 divide-y divide-line">{children}</ul>
      </SheetButton>
    ) : null;
  /** A tile that goes to a page. */
  const LinkTile = ({ href, n, icon, label, warm = true, testid }: { href: string; n: number | string; icon: string; label: string; warm?: boolean; testid?: string }) => (
    <Link href={href} className={cardCls(warm)} data-testid={testid}>
      <Num n={n} icon={icon} label={label} />
    </Link>
  );

  const Wrap = ({ children }: { children: React.ReactNode }) =>
    bare ? (
      <div aria-label={t("todayTitle")}>{children}</div>
    ) : (
      <section className="h-full rounded-2xl border border-line bg-white p-3 shadow-xs sm:p-4" aria-label={t("todayTitle")}>
        <header className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted">{t("todayTitle")}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${count ? "bg-marigold-100 text-marigold-700" : "bg-brand-50 text-brand-700"}`}>{count || "✓"}</span>
        </header>
        {children}
      </section>
    );
  return (
    <Wrap>
      {count === 0 ? (
        <p className="rounded-xl bg-canvas px-4 py-4 text-sm text-muted">{t("todayNothing")}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4" data-testid="today-tiles">
          {mParts.length > 0 && (
            <Link href="/maintenance" className={cardCls(true)} data-testid="today-maintenance">
              <span className="text-brand-700"><Glyph g="wrench" className="h-6 w-6" /></span>
              <span className="text-sm font-semibold text-brand-900">{t("navUpkeep")}</span>
              <span className="text-xs text-muted">{mParts.join(" · ")}</span>
            </Link>
          )}
          <Group id="claims" n={claims.length + waiting.length} icon="coin" label={t("tdClaims")}>
            {claims.map((c) => (
              <Row key={c.id}>
                <span className="min-w-0 text-base">
                  <span className="font-semibold">{t("todayClaim", { name: c.tenant.name.split(" ")[0], amt: taggedRupees(c.amount, c.paise) })}</span>
                  <span className="block text-sm text-muted">
                    {fmtDate(c.createdAt, lang)}
                    {c.utr ? ` · UTR ${c.utr}` : ""} · {t("todayClaimHint")}
                  </span>
                  {claimProofs.filter((p) => p.claimId === c.id).map((p) => (
                    <span key={p.id} className="mt-1 block text-sm">
                      <ScreenshotLink proof={p} />
                      <span className="block text-xs text-marigold-700">{(p.reasons as string[]).map((r) => t(`pfr_${r}` as Parameters<typeof t>[0])).join(", ")}</span>
                    </span>
                  ))}
                </span>
                <span className="flex gap-2">
                  <ActionButton action={confirmClaim.bind(null, c.id)} label={t("todayReceived")} className="btn-primary btn-sm" />
                  <ActionButton action={rejectClaim.bind(null, c.id)} label={t("todayNotReceived")} confirm={t("todayNotReceivedConfirm")} />
                </span>
              </Row>
            ))}
            {waiting.map((p) => (
              <Row key={`p${p.id}`}>
                <span className="min-w-0 text-base" data-testid="today-waiting-payment">
                  <span className="font-semibold">{t("todayClaim", { name: p.tenant.name.split(" ")[0], amt: rupees(p.amount) })}</span>
                  <span className="block text-sm text-muted">
                    {fmtDate(p.paidOn, lang)}
                    {p.reference ? ` · UTR ${p.reference}` : ""} · {t("todayClaimHint")}
                  </span>
                  <span className="mt-1 block text-sm">
                    <ScreenshotLink proof={p.screenshot} />
                  </span>
                </span>
                <PaymentConfirm id={p.id} />
              </Row>
            ))}
          </Group>
          <Group id="credits" n={credits.length} icon="bank" label={t("tdCredits")}>
            {credits.map((c) => (
              <Row key={c.id}>
                <span className="min-w-0 text-base">
                  <span className="font-semibold">{t("todayCredit", { amt: taggedRupees(Math.floor(c.amountPaise / 100), c.amountPaise % 100) })}</span>
                  <span className="block text-sm text-muted">{[c.payer, c.utr ? `UTR ${c.utr}` : null, fmtDate(c.createdAt, lang)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  <AssignCredit assign={assignCredit.bind(null, c.id)} tenants={tenants} label={t("todayAssign")} placeholder={t("todayWhose")} />
                  <ActionButton action={ignoreCredit.bind(null, c.id)} label={t("todayNotRent")} />
                </span>
              </Row>
            ))}
          </Group>
          <Group id="deposits" n={depReqs.length} icon="key" label={t("tdDeposit")}>
            {depReqs.map((r) => (
              <Row key={r.id}>
                <span className="text-base font-semibold">{t("todayDeposit", { name: r.tenant.name.split(" ")[0] })}</span>
                <Link href={`/tenants/${r.tenantId}/settlement`} className="btn-primary btn-sm">
                  {t("refundToTenant")}
                </Link>
              </Row>
            ))}
          </Group>
          <Group id="leaves" n={leaves.length} icon="door" label={t("tdLeaves")}>
            {leaves.map((r) => (
              <Row key={r.id}>
                <span className="text-base font-semibold">{t("todayLeave", { name: r.tenant.name.split(" ")[0], date: fmtDate(r.date, lang) })}</span>
                <span className="flex gap-2">
                  <ActionButton action={acceptLeave.bind(null, r.id)} label={t("todayAccept")} className="btn-primary btn-sm" />
                  <ActionButton action={dismissRequest.bind(null, r.id)} label={t("todayDismiss")} />
                </span>
              </Row>
            ))}
          </Group>
          <Group id="bills" n={bills.length} icon="receipt" label={t("tdBills")}>
            {bills.map((b) => (
              <Row key={`bill-${b.id}`}>
                <span className="text-base font-semibold">{t("todayBill", { name: b.name.split(" ")[0], amt: rupees(b.outstanding) })}</span>
                <a href={`/send?k=BILL&t=${b.id}`} target="_blank" rel="noreferrer" className="btn-wa btn-sm">
                  <WhatsAppIcon className="h-4 w-4" /> {t("todaySendBill")}
                </a>
              </Row>
            ))}
          </Group>
          <Group id="remind" n={remindOnly.length} icon="clock" label={t("tdRemind")}>
            {remindOnly.map((r) => (
              <Row key={`rem-${r.tenantId}`}>
                <span className="text-base font-semibold">{t("todayRemind", { name: r.tenant.name.split(" ")[0], amt: rupees(r.amount), n: r.daysLate })}</span>
                <a href={`/send?k=REMIND&t=${r.tenantId}`} target="_blank" rel="noreferrer" className="btn-wa btn-sm">
                  <WhatsAppIcon className="h-4 w-4" /> {t("remind")}
                </a>
              </Row>
            ))}
          </Group>
          <Group id="calls" n={lad.calls.length} icon="phone" label={t("tdCalls")}>
            {lad.calls.map((c) => (
              <Row key={`call-${c.tenant.id}`}>
                <span className="text-base">
                  <span className="font-semibold">{t("todayCall", { name: c.tenant.name.split(" ")[0], amt: rupees(c.amount) })}</span>
                  <span className="block text-sm text-muted">{t("todayCallHint")}</span>
                </span>
                <a href={`tel:${c.tenant.phone}`} className="btn-secondary btn-sm">
                  {t("call")}
                </a>
              </Row>
            ))}
          </Group>
          {onboarding > 0 && <LinkTile href="/tenants/onboard" n={onboarding} icon="userplus" label={t("obToday")} testid="today-onboard" />}
          {joining > 0 && <LinkTile href="/tenants/joining" n={joining} icon="userplus" label={t("tdJoiners")} testid="today-joiners" />}
          {complaints > 0 && <LinkTile href="/complaints" n={complaints} icon="alertchat" label={t("tdComplaints")} warm={false} testid="today-complaints" />}
          {cashTotal > 0 && (isOwner ? <LinkTile href="/staff" n={rupees(cashTotal)} icon="cash" label={t("tdCash")} warm={false} testid="today-cash" /> : <div className={cardCls(false)}><Num n={rupees(cashTotal)} icon="cash" label={t("tdCashMine")} /></div>)}
        </div>
      )}
    </Wrap>
  );
}
