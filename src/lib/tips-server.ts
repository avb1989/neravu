import "server-only";
import { db } from "./db";
import { bedsView, leakageView } from "./money";
import { ownerReplaceWatch } from "./replace-watch-server";
import { diffDays, today } from "./dates";
import { cityForecast, cityState } from "./weather";
import { VEG_LIST, paidPerKg, shopPriceRange } from "./mandi";
import { wholesaleFor } from "./mandi-server";
import { forecastSignals, groceryTip, heatTip, rainTip, sampleOutsideTips, seasonTip } from "./tips-outside";
import { TESTING_PHASE } from "./testing";
import { detectItem } from "./replace-watch";
import { emptyBedTip, jobRisk, jobTip, overDepositTip, rankTips, repairTip, type Tip } from "./tips";

const SHARED_ITEMS = ["GEYSER", "RO", "PUMP", "INVERTER", "WASHER", "ROUTER"];
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/** The tips for this owner, strongest first, without the ones they chose "Not now" on. */
export async function ownerTips(ownerId: string, now = new Date()): Promise<Tip[]> {
  const asOf = today(now);
  const [tenants, leak, beds, rooms, history, repairs, jobs, hidden] = await Promise.all([
    db.tenant.findMany({
      where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, name: true, monthlyRent: true, deposit: true, status: true, moveOutDate: true, propertyId: true, bed: { select: { room: { select: { number: true } } } } },
    }),
    leakageView(ownerId, asOf),
    bedsView(ownerId, asOf),
    db.room.findMany({ where: { property: { ownerId } }, select: { number: true, sharing: true, propertyId: true } }),
    db.bed.findMany({
      where: { room: { property: { ownerId } } },
      select: { room: { select: { sharing: true } }, tenants: { select: { moveInDate: true, moveOutDate: true }, orderBy: { moveInDate: "asc" } } },
    }),
    ownerReplaceWatch(ownerId, now),
    db.recurringJob.findMany({ where: { ownerId, active: true, nextDue: { lt: new Date(asOf.getTime() - 14 * 86400000) } }, select: { id: true, title: true, everyDays: true, nextDue: true, cost: true, propertyId: true } }),
    db.tipDismissal.findMany({ where: { ownerId, until: { gt: now } }, select: { key: true } }),
  ]);

  const pgMonthlyRent = tenants.reduce((s, t) => s + t.monthlyRent, 0);
  const tips: (Tip | null)[] = [];

  // 1. Tenants who owe more than the deposit that covers them.
  const owed = new Map<string, number>();
  for (const r of leak.rows) if (!r.left && r.kind !== "DEPOSIT") owed.set(r.tenantId, (owed.get(r.tenantId) ?? 0) + r.amount);
  for (const t of tenants) {
    const o = owed.get(t.id) ?? 0;
    if (o > t.deposit) {
      const noticeInDays = t.status === "NOTICE" && t.moveOutDate ? diffDays(t.moveOutDate, asOf) : null;
      tips.push(overDepositTip({ id: t.id, name: t.name, owed: o, deposit: t.deposit, monthlyRent: t.monthlyRent, noticeInDays, pgMonthlyRent, tenants: tenants.length }));
    }
  }

  // 2. Beds empty for a long time: the longest one in each room, with how fast that kind of room usually fills.
  const sharingOf = new Map(rooms.map((r) => [`${r.propertyId}|${r.number}`, r.sharing]));
  const gaps = new Map<number, number[]>();
  for (const b of history) {
    for (let k = 1; k < b.tenants.length; k++) {
      const prev = b.tenants[k - 1], next = b.tenants[k];
      if (!prev.moveOutDate || !next.moveInDate) continue;
      const gap = diffDays(next.moveInDate, prev.moveOutDate);
      if (gap >= 0 && gap < 365 && diffDays(asOf, next.moveInDate) <= 365) gaps.set(b.room.sharing, [...(gaps.get(b.room.sharing) ?? []), gap]);
    }
  }
  const totalBeds = beds.total;
  const perRoom = new Map<string, { propertyId: string; room: string; bedId: string; days: number; rent: number }>();
  for (const p of beds.properties) {
    for (const b of p.beds) {
      if (b.tenant) continue;
      const key = `${p.id}|${b.room}`;
      const cur = perRoom.get(key);
      if (!cur || b.vacantDays > cur.days) perRoom.set(key, { propertyId: p.id, room: b.room, bedId: b.id, days: b.vacantDays, rent: b.rent });
    }
  }
  const empties = [...perRoom.values()].sort((a, b) => b.rent * b.days - a.rent * a.days).slice(0, 2);
  for (const e of empties) {
    const sharing = sharingOf.get(`${e.propertyId}|${e.room}`) ?? 1;
    const samples = gaps.get(sharing) ?? [];
    tips.push(emptyBedTip({ id: e.bedId, room: e.room, sharing, days: e.days, rent: e.rent, totalBeds, pgMonthlyRent, typicalGapDays: samples.length >= 3 ? median(samples) : null }));
  }

  // 3. Appliances that keep needing repairs.
  for (const r of repairs) {
    const shared = SHARED_ITEMS.includes(r.item) || !r.room;
    const people = shared
      ? tenants.filter((t) => !r.propertyId || t.propertyId === r.propertyId).length
      : tenants.filter((t) => t.propertyId === r.propertyId && t.bed?.room.number === r.room).length;
    tips.push(repairTip({ item: r.item, room: r.room, repairs: r.repairs, spent: r.spent, price: r.price, pct: r.pct, recent: r.recent, level: r.level, people: Math.max(1, people), sharedBy: shared }));
  }

  // 4. Routine jobs that are long overdue.
  for (const j of jobs) {
    const people = tenants.filter((t) => !j.propertyId || t.propertyId === j.propertyId).length;
    tips.push(jobTip({ id: j.id, title: j.title, overdueDays: diffDays(asOf, j.nextDue), everyDays: j.everyDays, cost: j.cost, people: Math.max(1, people), risk: jobRisk(j.title), pgMonthlyRent }));
  }

  // 5. From outside: the weather in the PG's city, and the time of year.
  const [props, assets, past] = await Promise.all([
    db.property.findMany({ where: { ownerId }, select: { id: true, city: true } }),
    db.asset.findMany({ where: { ownerId, kind: "AC" }, select: { propertyId: true } }),
    db.complaint.findMany({ where: { ownerId, createdAt: { gte: new Date(now.getTime() - 365 * 86400000) } }, select: { title: true, details: true, propertyId: true } }),
  ]);
  const cityOf = new Map(props.map((p) => [p.id, (p.city ?? "").trim()]));
  const cities = [...new Set(props.map((p) => (p.city ?? "").trim()).filter(Boolean))];
  const heatAt = Number(process.env.TIPS_HEAT_C) || 34;
  const forecasts = await Promise.all(cities.map(async (c) => [c, await cityForecast(c)] as const));
  for (const [city, days] of forecasts) {
    if (!days) continue;
    const ids = new Set(props.filter((p) => (p.city ?? "").trim() === city).map((p) => p.id));
    const here = tenants.filter((t) => ids.has(t.propertyId)).length;
    if (!here) continue;
    const sig = forecastSignals(days, heatAt);
    const mine = past.filter((c) => c.propertyId && ids.has(c.propertyId));
    const acs = assets.filter((a) => a.propertyId && ids.has(a.propertyId)).length + (mine.some((c) => detectItem(c.title, c.details) === "AC") ? 1 : 0);
    if (sig.heat) tips.push(heatTip({ city, startsIn: sig.heat.startsIn, max: sig.heat.max, acs, acRepairs: mine.filter((c) => detectItem(c.title, c.details) === "AC").length, tenants: here }));
    if (sig.rain) tips.push(rainTip({ city, startsIn: sig.rain.startsIn, mm: sig.rain.mm, leaks: mine.filter((c) => /leak|seep|damp|ceiling|roof|terrace|ಸೋರಿಕೆ|ತೇವ|లీక్|टपक|लीक|सीलन/i.test(`${c.title} ${c.details ?? ""}`)).length, tenants: here }));
  }
  tips.push(seasonTip({ now, vacantBeds: beds.vacant, vacantRent: beds.vacantRent, totalBeds: beds.total, pgMonthlyRent }));

  // 6. Groceries: what the PG paid per kg on its bills against the market. Needs the connection to the price data; without it the example card stays.
  const mandiOn = !!process.env.DATA_GOV_IN_KEY;
  if (mandiOn) {
    const biggest = props.map((p) => ({ city: (p.city ?? "").trim(), n: tenants.filter((t) => t.propertyId === p.id).length })).filter((x) => x.city).sort((a, b) => b.n - a.n)[0];
    const state = biggest ? await cityState(biggest.city) : null;
    if (state) {
      const lines = await db.expenseItem.findMany({ where: { expense: { ownerId, spentOn: { gte: new Date(now.getTime() - 60 * 86400000) } } }, select: { name: true, quantity: true, amount: true } });
      for (const veg of VEG_LIST) {
        const paid = paidPerKg(lines, veg);
        if (!paid) continue;
        const w = await wholesaleFor(state, veg);
        if (!w) continue;
        const range = shopPriceRange(veg, w.perKg);
        tips.push(groceryTip({ veg, paidKg: paid.perKg, kg: paid.kg, buys: paid.buys, wholesaleKg: w.perKg, shopLow: range.low, shopHigh: range.high, near: w.near, tenants: tenants.length, pgMonthlyRent }));
      }
    }
  }

  // With the price connection on and no real groceries card yet, show an example built from today's real wholesale price (onion) and a made-up price paid.
  let groceryExample: Tip[] = [];
  if (mandiOn && TESTING_PHASE && !tips.some((t) => t?.id.startsWith("grocery-"))) {
    const biggest = props.map((p) => ({ city: (p.city ?? "").trim(), n: tenants.filter((t) => t.propertyId === p.id).length })).filter((x) => x.city).sort((a, b) => b.n - a.n)[0];
    const state = (biggest ? await cityState(biggest.city) : null) ?? "Karnataka";
    const w = await wholesaleFor(state, "ONION");
    if (w) {
      const range = shopPriceRange("ONION", w.perKg);
      const t = groceryTip({ veg: "ONION", paidKg: Math.round(range.high * 1.4), kg: 60, buys: 4, wholesaleKg: w.perKg, shopLow: range.low, shopHigh: range.high, near: w.near, tenants: tenants.length, pgMonthlyRent });
      if (t) groceryExample = [{ ...t, id: "sample-grocery-live", sample: true, rank: -1 }];
    }
  }
  const hide = new Set(hidden.map((h) => h.key));
  const real = rankTips(tips.filter((t) => !t || !hide.has(t.id)));
  // While the app is in its testing phase, the tips that still need a data connection show as marked examples, after the real ones.
  return TESTING_PHASE ? [...real, ...groceryExample.filter((t) => !hide.has(t.id)), ...sampleOutsideTips([...(mandiOn ? ["sample-groceries"] : []), ...(real.some((t) => t.id.startsWith("repair-AC")) ? ["sample-ac"] : [])]).filter((t) => !hide.has(t.id))] : real;
}
