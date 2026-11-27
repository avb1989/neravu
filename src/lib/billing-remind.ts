import "server-only";
import { db } from "./db";
import { pricePerPg } from "./neravu-billing";
import { coveredUntil, reminderStage, type ReminderStage } from "./billing-rules";
import { notifyTeam } from "./notify";
import { rupees } from "./format";

const KEY: Record<ReminderStage, "billRemT7" | "billRemT3" | "billRemT1" | "billRemT0" | "billRemLate" | "billRemLast" | "billRemLock"> = {
  "T-7": "billRemT7",
  "T-3": "billRemT3",
  "T-1": "billRemT1",
  T0: "billRemT0",
  "T+3": "billRemLate",
  "T+6": "billRemLast",
  LOCK: "billRemLock",
};

/**
 * Once a day: tell each owner who is near the end of what they have paid (or been given free) to pay. A week before, 3 days, 1 day, the day itself,
 * 3 and 6 days after, and once more when the PG turns view-only. Each step goes once for each period of cover, and only the latest step reached is
 * sent, so a day the job did not run never causes a pile of messages. Goes to the owner's own phones (and email), not the staff.
 */
export async function sendBillingReminders(now = new Date()): Promise<{ owners: number; sent: number }> {
  const price = await pricePerPg();
  if (price === null) return { owners: 0, sent: 0 }; // nobody is charged until a price is set
  const owners = await db.owner.findMany({
    where: { approvalStatus: "APPROVED", blockedAt: null },
    select: { id: true, createdAt: true, freeUntil: true, paidUntil: true, _count: { select: { properties: true } } },
  });
  let sent = 0;
  let checked = 0;
  for (const o of owners) {
    if (o._count.properties < 1) continue; // nothing to pay for yet
    checked++;
    const end = coveredUntil(o);
    const stage = reminderStage(end, now);
    if (!stage) continue;
    // Claim the step first (the unique row), so two runs at once cannot both send it.
    const claimed = await db.billingReminder.create({ data: { ownerId: o.id, stage, coverEnd: end } }).then(() => true, () => false);
    if (!claimed) continue;
    const amt = rupees(o._count.properties * price);
    const days = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
    await notifyTeam({ ownerId: o.id, flow: "billing-due", ownerOnly: true, path: "/billing", text: (t) => t(KEY[stage], { amt, n: days }) });
    sent++;
  }
  return { owners: checked, sent };
}
