import "server-only";
import { db } from "./db";
import { bedsView, caretakerCash, leakageView } from "./money";
import { buildMoneyWatch, emptyBedLoss, type WatchItem } from "./money-watch";
import { ownerReplaceWatch } from "./replace-watch-server";

/** Everything that needs the owner's attention about money, in one list (see money-watch.ts). */
export async function ownerMoneyWatch(ownerId: string, asOf: Date): Promise<WatchItem[]> {
  const [repairs, leak, held, beds, tenants] = await Promise.all([
    ownerReplaceWatch(ownerId, new Date()),
    leakageView(ownerId, asOf),
    caretakerCash(ownerId, asOf),
    bedsView(ownerId, asOf),
    db.tenant.findMany({ where: { ownerId, status: { in: ["ACTIVE", "NOTICE"] } }, select: { id: true, deposit: true } }),
  ]);
  // A tenant owes more than the deposit that covers it: the unpaid rent and charges (not the deposit itself) against the deposit.
  const deposit = new Map(tenants.map((t) => [t.id, t.deposit ?? 0]));
  const owed = new Map<string, number>();
  for (const r of leak.rows) if (!r.left && r.kind !== "DEPOSIT" && deposit.has(r.tenantId)) owed.set(r.tenantId, (owed.get(r.tenantId) ?? 0) + r.amount);
  const over = [...owed.entries()].filter(([id, amt]) => amt > (deposit.get(id) ?? 0));
  return buildMoneyWatch({
    repairs,
    overDeposit: { count: over.length, amount: over.reduce((s, [, a]) => s + a, 0) },
    leftDues: { count: leak.leftCount, amount: leak.left },
    caretaker: held.map((h) => ({ name: h.name, amount: h.amount, oldestDays: h.oldestDays })),
    emptyBeds: emptyBedLoss(beds.properties.flatMap((p) => p.beds).filter((b) => !b.tenant)),
    discounts: { count: leak.discounts.length, perMonth: leak.discounts.reduce((s, d) => s + d.amount, 0) },
  });
}
