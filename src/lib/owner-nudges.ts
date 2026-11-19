import "server-only";
import { db } from "./db";
import { fmtDate, rupees } from "./format";
import { asLang, makeT } from "./i18n";
import { tenantBalances } from "./ledger";
import { caretakerCash, cashPosition, earnedIn } from "./money";
import { alertOwner } from "./wa-care";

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
  const t = makeT(asLang(o.language));
  let sent = 0;
  for (const h of await caretakerCash(o.id, asOf)) {
    if (h.oldestDays < 3 || !(await once(`held:${o.id}:${h.staffId}:${day(asOf)}`))) continue;
    const r = await alertOwner(o.id, t("onHeldCash", { name: h.name.split(" ")[0], amt: rupees(h.amount), n: h.oldestDays, url: `${origin()}/money/caretaker` }));
    if (r.ok) sent++;
  }
  return sent;
}

/** 9 PM: there was cash in or out today and the day is not closed. */
export async function cashBookNudge(o: Owner, asOf: Date): Promise<number> {
  const [closed, pos] = await Promise.all([db.dayClose.findUnique({ where: { ownerId_day: { ownerId: o.id, day: asOf } } }), cashPosition(o.id, asOf)]);
  if (closed || (!pos.cashIn && !pos.cashOut)) return 0;
  if (!(await once(`cashbook:${o.id}:${day(asOf)}`))) return 0;
  const t = makeT(asLang(o.language));
  const r = await alertOwner(o.id, t("onCashBook", { amt: rupees(pos.expected), url: `${origin()}/cashbook` }));
  return r.ok ? 1 : 0;
}

/** The 1st of the month: last month collected, spent, profit, and what tenants owe now. */
export async function monthSummaryNudge(o: Owner, asOf: Date): Promise<number> {
  if (asOf.getUTCDate() !== 1) return 0;
  const from = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth() - 1, 1));
  if (!(await once(`monthsum:${o.id}:${day(from).slice(0, 7)}`))) return 0;
  const [inc, out, balances] = await Promise.all([
    earnedIn(o.id, from, asOf),
    db.expense.aggregate({ where: { ownerId: o.id, spentOn: { gte: from, lt: asOf } }, _sum: { amount: true } }),
    tenantBalances(o.id),
  ]);
  const spent = out._sum.amount ?? 0;
  const dues = [...balances.values()].reduce((s, b) => s + Math.max(0, b.outstanding), 0);
  const lang = asLang(o.language);
  const t = makeT(lang);
  const month = from.toLocaleDateString(lang === "en" ? "en-IN" : `${lang}-IN`, { month: "long", year: "numeric", timeZone: "UTC" });
  const r = await alertOwner(o.id, t("onMonth", { month, inAmt: rupees(inc.earned), out: rupees(spent), profit: rupees(inc.earned - spent), dues: rupees(dues), url: `${origin()}/dashboard?v=money` }));
  return r.ok ? 1 : 0;
}


/**
 * The 1st of the month, for owners who share electricity bills: last month's bills still to enter, room by room.
 * Only rooms someone stayed in, and only owners who have entered a bill before.
 */
export async function electricityNudge(o: Owner, asOf: Date): Promise<number> {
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
}

/**
 * Morning: leads whose follow-up date is today (or has passed and they are still open). One message listing them,
 * so the owner calls them back. Once a day.
 */
export async function leadFollowUpNudge(o: Owner, asOf: Date): Promise<number> {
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
}
