import "server-only";
import { db } from "./db";
import { addDays, diffDays, today } from "./dates";
import { billStage, type BillStage } from "./bills";
import { notifyTeam } from "./notify";
import { rupees } from "./format";

const KEY = { SOON: "bbRemSoon", T1: "bbRemT1", T0: "bbRemT0", L1: "bbRemLate", L3: "bbRemLate", L7: "bbRemLate", L14: "bbRemLate", L30: "bbRemLate" } as const satisfies Record<BillStage, "bbRemSoon" | "bbRemT1" | "bbRemT0" | "bbRemLate">;

/**
 * Once a day: tell the people who look after bills (the owner, and managers, accountants and co-owners) about bills that are due soon or late.
 * Each bill is told about when it comes within its reminder days, the day before, on the day, and then 1, 3, 7, 14 and 30 days late; every step goes once
 * for each due date, and only the latest step reached is sent. Several bills for one owner become one message. Phone alert and email, no WhatsApp.
 */
export async function sendBillReminders(now = new Date()): Promise<{ owners: number; sent: number }> {
  const asOf = today(now);
  const bills = await db.bill.findMany({
    where: { status: "ACTIVE", nextDue: { lte: addDays(asOf, 60) }, owner: { approvalStatus: "APPROVED", blockedAt: null } },
    select: { id: true, ownerId: true, name: true, amount: true, nextDue: true, remindDays: true },
    orderBy: { nextDue: "asc" },
  });
  const byOwner = new Map<string, { name: string; amount: number; stage: BillStage; days: number }[]>();
  for (const b of bills) {
    const days = diffDays(b.nextDue, asOf);
    const stage = billStage(days, b.remindDays);
    if (!stage) continue;
    // Claim the step first (the unique row), so two runs at once cannot both send it.
    const claimed = await db.billReminder.create({ data: { billId: b.id, due: b.nextDue, stage } }).then(() => true, () => false);
    if (!claimed) continue;
    byOwner.set(b.ownerId, [...(byOwner.get(b.ownerId) ?? []), { name: b.name, amount: b.amount, stage, days }]);
  }
  let sent = 0;
  for (const [ownerId, list] of byOwner) {
    const one = list.length === 1 ? list[0] : null;
    await notifyTeam({
      ownerId,
      flow: "bill-reminder",
      onlyRoles: ["MANAGER", "ACCOUNTANT", "CO_OWNER"],
      path: "/bills",
      text: (t) => {
        if (one) return t(KEY[one.stage], { name: one.name, n: Math.abs(one.days), amt: one.amount > 0 ? ` (${rupees(one.amount)})` : "" });
        const names = list.slice(0, 3).map((x) => x.name).join(", ") + (list.length > 3 ? "…" : "");
        return t("bbRemMany", { n: list.length, names });
      },
    });
    sent += list.length;
  }
  return { owners: byOwner.size, sent };
}
