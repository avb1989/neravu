/**
 * Money watch: the places where an owner is losing money, may lose it, or leaves it on the table. One list, biggest rupees first inside each group.
 * Only what needs a decision is shown. Pure rules here; the numbers come from money.ts (see money-watch-server.ts).
 */
import type { ItemKind, WatchRow } from "./replace-watch";

export type Group = "lose" | "leak" | "upside";
export type WatchItem = {
  id: string;
  group: Group;
  /** Rupees the headline is about. */
  amount: number;
  /** Message key and its values, for the sentence under the amount. */
  title: { key: string; vars: Record<string, string | number> };
  advice: string;
  href: string;
  /** Appliance rows carry their appliance, to name it in the owner's language. */
  item?: ItemKind;
};

export type WatchInput = {
  repairs: (WatchRow & { propertyName: string | null })[];
  /** Tenants still staying whose unpaid rent and charges are more than their deposit. */
  overDeposit: { count: number; amount: number };
  /** Unpaid money of tenants who have already moved out. */
  leftDues: { count: number; amount: number };
  /** Cash a caretaker took and has not handed over. */
  caretaker: { name: string; amount: number; oldestDays: number }[];
  /** Beds empty for a while, with what they have cost so far. */
  emptyBeds: { count: number; lostSoFar: number };
  /** Rent agreed below the room's rate. */
  discounts: { count: number; perMonth: number };
};

export const CARETAKER_DAYS = 5;
export const EMPTY_BED_DAYS = 15;

const ORDER: Group[] = ["lose", "leak", "upside"];

export function buildMoneyWatch(i: WatchInput): WatchItem[] {
  const out: WatchItem[] = [];
  if (i.overDeposit.count > 0 && i.overDeposit.amount > 0)
    out.push({ id: "overDeposit", group: "lose", amount: i.overDeposit.amount, title: { key: "mwOverDeposit", vars: { n: i.overDeposit.count } }, advice: "mwOverDepositAdvice", href: "/money/dues" });
  if (i.leftDues.count > 0 && i.leftDues.amount > 0)
    out.push({ id: "leftDues", group: "lose", amount: i.leftDues.amount, title: { key: "mwLeftDues", vars: { n: i.leftDues.count } }, advice: "mwLeftDuesAdvice", href: "/money/leakage" });
  for (const r of i.repairs)
    out.push({ id: `repair-${r.item}-${r.propertyId}-${r.room}`, group: "lose", amount: r.spent, title: { key: "mwRepair", vars: { n: r.repairs, price: r.price, pct: Math.min(r.pct, 100), room: r.room ?? "", level: r.level } }, advice: r.level === "replace" ? "mwRepairReplace" : "mwRepairWatch", href: "/complaints", item: r.item });
  const held = i.caretaker.filter((c) => c.oldestDays >= CARETAKER_DAYS && c.amount > 0);
  if (held.length) {
    const top = [...held].sort((a, b) => b.amount - a.amount)[0];
    out.push({ id: "caretaker", group: "leak", amount: held.reduce((s, c) => s + c.amount, 0), title: { key: "mwCaretaker", vars: { name: top.name, days: Math.max(...held.map((c) => c.oldestDays)) } }, advice: "mwCaretakerAdvice", href: "/money/caretaker" });
  }
  if (i.emptyBeds.count > 0 && i.emptyBeds.lostSoFar > 0)
    out.push({ id: "emptyBeds", group: "leak", amount: i.emptyBeds.lostSoFar, title: { key: "mwEmptyBeds", vars: { n: i.emptyBeds.count, days: EMPTY_BED_DAYS } }, advice: "mwEmptyBedsAdvice", href: "/money/vacancy" });
  if (i.discounts.count > 0 && i.discounts.perMonth > 0)
    out.push({ id: "discounts", group: "upside", amount: i.discounts.perMonth, title: { key: "mwDiscounts", vars: { n: i.discounts.count } }, advice: "mwDiscountsAdvice", href: "/money/leakage" });
  return out.sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || b.amount - a.amount);
}

/** What empty beds have cost so far: each bed's monthly rent, for the days it stood empty. Only beds empty for EMPTY_BED_DAYS or more. */
export function emptyBedLoss(beds: { rent: number; vacantDays: number }[]): { count: number; lostSoFar: number } {
  const long = beds.filter((b) => b.vacantDays >= EMPTY_BED_DAYS);
  return { count: long.length, lostSoFar: Math.round(long.reduce((s, b) => s + (b.rent * b.vacantDays) / 30, 0)) };
}
