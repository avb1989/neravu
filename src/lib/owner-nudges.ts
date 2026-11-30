import { monthlyCostRows } from "./money";
import "server-only";
import { db } from "./db";
import { fmtDate, rupees } from "./format";
import { asLang, makeT } from "./i18n";
import { tenantBalances } from "./ledger";
import { caretakerCash, cashPosition, revenueRows } from "./money";
import { alertOwner } from "./wa-care";
import { alertFinanceStaff } from "./wa-staff";
import { inFlow } from "./wa-flow-context";

/**
 * Short WhatsApp nudges to the owner about money, each sent at most once (a key per day or month):
 * cash a caretaker has held for 3+ days, the cash book not closed at 9 PM, and last month in numbers on the 1st.
 */
type Owner = { id: string; language: string };

async function once(key: string): Promise<boolean> {
  try {
    await db.careNotice.create({ data: { key } });
    return true;
  } catch {
    return false; // already sent
  }
}
const origin = () => (process.env.APP_URL ?? "").replace(/\/$/, "");
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Morning: a caretaker has held tenants' cash for 3 days or more. */
export async function heldCashNudge(o: Owner, asOf: Date): Promise<number> {
  return inFlow("owner-held-cash", async () => {
  const t = makeT(asLang(o.language));
  let sent = 0;
  for (const h of await caretakerCash(o.id, asOf)) {
    if (h.oldestDays < 3 || !(await once(`held:${o.id}:${h.staffId}:${day(asOf)}`))) continue;
    const r = await alertOwner(o.id, t("onHeldCash", { name: h.name.split(" ")[0], amt: rupees(h.amount), n: h.oldestDays, url: `${origin()}/money/caretaker` }));
    if (r.ok) sent++;
  }
  return sent;
  });
}

/** 9 PM: there was cash in or out today and the day is not closed. */
export async function cashBookNudge(o: Owner, asOf: Date): Promise<number> {
  return inFlow("owner-cash-book", async () => {
  const [closed, pos] = await Promise.all([db.dayClose.findUnique({ where: { ownerId_day: { ownerId: o.id, day: asOf } } }), cashPosition(o.id, asOf)]);
  if (closed || (!pos.cashIn && !pos.cashOut)) return 0;
  if (!(await once(`cashbook:${o.id}:${day(asOf)}`))) return 0;
  const t = makeT(asLang(o.language));
  const r = await alertOwner(o.id, t("onCashBook", { amt: rupees(pos.expected), url: `${origin()}/cashbook` }));
  return r.ok ? 1 : 0;
  });
}

/** The 1st of the month: last month collected, spent, profit, and what tenants owe now. */
export async function monthSummaryNudge(o: Owner, asOf: Date): Promise<number> {
  return inFlow("owner-month", async () => {
  if (asOf.getUTCDate() !== 1) return 0;
  const from = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - 1, 1));
  if (!(await once(`monthsum:${o.id}:${day(from).slice(0, 7)}`))) return 0;
  const monthEnd = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  const [inc, out, balances] = await Promise.all([
    // What the month earned: rent counts in the month it is for, paid or not.
    revenueRows(o.id, from, monthEnd).then((rows) => ({ earned: rows.reduce((s, r) => s + r.amount, 0) })),
    // The month's real cost: a big bill counts a share in each month it covers.
    monthlyCostRows(o.id, from, new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1))),
    tenantBalances(o.id),
  ]);
  const spent = out.reduce((s, r) => s + r.amount, 0);
  const dues = [...balances.values()].reduce((s, b) => s + Math.max(0, b.outstanding), 0);
  const lang = asLang(o.language);
  const t = makeT(lang);
  const month = from.toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { month: "long", year: "numeric", timeZone: "UTC" });
  const r = await alertOwner(o.id, t("onMonth", { month, inAmt: rupees(inc.earned), out: rupees(spent), profit: rupees(inc.earned - spent), dues: rupees(dues), url: `${origin()}/dashboard?v=money` }));
  return r.ok ? 1 : 0;
  });
}


/**
 * The 1st of the month, for owners who share electricity bills: last month's bills still to enter, room by room.
 * Only rooms someone stayed in, and only owners who have entered a bill before.
 */
export async function electricityNudge(o: Owner, asOf: Date): Promise<number> {
  return inFlow("owner-electricity", async () => {
  if (asOf.getUTCDate() !== 1) return 0;
  const from = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - 1, 1));
  const period = day(from).slice(0, 7);
  if (!(await db.electricityBill.findFirst({ where: { ownerId: o.id }, select: { id: true } }))) return 0;
  const [stayed, entered] = await Promise.all([
    db.room.findMany({
      where: { property: { ownerId: o.id }, beds: { some: { tenants: { some: { moveInDate: { lt: asOf }, OR: [{ moveOutDate: null }, { moveOutDate: { gte: from } }] } } } } },
      select: { id: true },
    }),
    db.electricityBill.findMany({ where: { ownerId: o.id, period }, select: { roomId: true } }),
  ]);
  const done = new Set(entered.map((e) => e.roomId));
  const left = stayed.filter((r) => !done.has(r.id)).length;
  if (!left || !(await once(`elec:${o.id}:${period}`))) return 0;
  const lang = asLang(o.language);
  const t = makeT(lang);
  const month = from.toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { month: "long", timeZone: "UTC" });
  const r = await alertOwner(o.id, t("onElec", { month, n: left, url: `${origin()}/electricity` }));
  return r.ok ? 1 : 0;
  });
}

/**
 * Morning: leads whose follow-up date is today (or has passed and they are still open). One message listing them,
 * so the owner calls them back. Once a day.
 */
export async function leadFollowUpNudge(o: Owner, asOf: Date): Promise<number> {
  return inFlow("owner-leads", async () => {
  const leads = await db.lead.findMany({
    where: { ownerId: o.id, status: { in: ["NEW", "CONTACTED", "VISIT"] }, followUpOn: { not: null, lt: new Date(asOf.getTime() + 86400_000), gte: new Date(asOf.getTime() - 14 * 86400_000) } },
    select: { name: true, phone: true, followUpOn: true, createdAt: true },
    orderBy: { followUpOn: "asc" },
    take: 20,
  });
  if (!leads.length || !(await once(`leadfu:${o.id}:${day(asOf)}`))) return 0;
  const lang = asLang(o.language);
  const t = makeT(lang);
  const lines = leads.slice(0, 5).map((l) =>
    l.followUpOn! < asOf
      ? t("onLeadLate", { name: l.name, phone: l.phone, date: fmtDate(l.followUpOn!, lang) })
      : t("onLeadLine", { name: l.name, phone: l.phone, date: fmtDate(l.createdAt, lang) }),
  );
  const more = leads.length > 5 ? ` ${t("onLeadMore", { n: leads.length - 5 })}` : "";
  const r = await alertOwner(o.id, t("onLeads", { n: leads.length, list: lines.join("; "), url: `${origin()}/leads` }) + more);
  return r.ok ? 1 : 0;
  });
}

/**
 * Morning: payments have been waiting 3 days or more to be checked against the bank. The owner and the staff whose role can do
 * the bank check (accountant, co-owner) are told, and again every 3 days until nothing is waiting that long.
 */
export async function bankCheckNudge(o: Owner, asOf: Date, now: Date = new Date()): Promise<number> {
  return inFlow("bank-check-reminder", async () => {
  const old = await db.payment.findMany({
    where: {
      tenant: { ownerId: o.id },
      amount: { gt: 0 },
      reconciledAt: null,
      method: "UPI",
      createdAt: { lte: new Date(now.getTime() - 3 * 86_400_000 + 3_600_000) },
      AND: [{ OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] }, { OR: [{ bankStatus: null }, { bankStatus: "AMOUNT_UNREAD" }, { bankStatus: "NO_UTR" }] }],
    },
    select: { paidOn: true },
  });
  if (old.length === 0) return 0;
  // Once every 3 days (a little slack, so a daily job on day 3 still sends).
  const recent = await db.careNotice.findFirst({ where: { key: { startsWith: `bankcheck:${o.id}:` }, createdAt: { gte: new Date(now.getTime() - 3 * 86_400_000 + 2 * 3_600_000) } }, select: { key: true } });
  if (recent) return 0;
  if (!(await once(`bankcheck:${o.id}:${day(asOf)}`))) return 0;
  const oldest = old.reduce((a, p) => (p.paidOn < a ? p.paidOn : a), old[0].paidOn);
  const text = (t: ReturnType<typeof makeT>) => t("onBankCheck", { n: old.length, date: fmtDate(oldest, asLang(o.language)), url: `${origin()}/payments/bank-check` });
  const r = await alertOwner(o.id, text(makeT(asLang(o.language))));
  await alertFinanceStaff(o.id, (t) => text(t));
  return r.ok ? 1 : 0;
  });
}
