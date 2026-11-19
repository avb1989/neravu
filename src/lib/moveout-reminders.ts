import "server-only";
import { db } from "./db";
import { addDays, today } from "./dates";
import { fmtDate, rupees } from "./format";
import { asLang } from "./i18n";
import { settlementDraft } from "./refund";
import { tellTenant } from "./tell-tenant";
import { inFlow } from "./wa-flow-context";

/**
 * Two days before a tenant's move-out date: remind them, with what they still owe (or about how much deposit
 * comes back) and their My PG link. Each tenant gets it once.
 */
export async function moveOutReminders(asOf: Date = today()): Promise<number> {
  return inFlow("moveout-reminder", async () => {
  const day = addDays(asOf, 2);
  const leaving = await db.tenant.findMany({
    where: { status: "NOTICE", moveOutDate: { gte: day, lt: addDays(day, 1) } },
    select: { id: true, ownerId: true, language: true, owner: { select: { language: true } } },
  });
  let sent = 0;
  for (const l of leaving) {
    try {
      await db.careNotice.create({ data: { key: `moveout2:${l.id}:${day.toISOString().slice(0, 10)}` } });
    } catch {
      continue; // already reminded
    }
    const d = await settlementDraft(l.ownerId, l.id);
    if (!d) continue;
    const lang = asLang(l.language ?? l.owner.language);
    await tellTenant(l.ownerId, l.id, (tt, c) =>
      tt(d.owes > 0 ? "ttMoveOutOwes" : "ttMoveOutRefund", { date: fmtDate(d.moveOut, lang), pg: c.pg, amt: rupees(d.owes > 0 ? d.owes : d.refund), url: c.url }),
    );
    sent++;
  }
  return sent;
  });
}
