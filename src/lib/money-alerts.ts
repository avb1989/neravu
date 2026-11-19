import "server-only";
import { db } from "./db";
import { makeT, type Lang } from "./i18n";
import { rupees } from "./format";
import { today } from "./dates";
import { alertOwner } from "./wa-care";
import { inFlow } from "./wa-flow-context";
import { caretakerCash } from "./money";

/**
 * A short WhatsApp to the owner the moment a caretaker spends money or takes cash, so the owner
 * hears it from the app and not from a notebook a week later. Never throws: money entry must not fail
 * because WhatsApp is slow. The owner can switch it off (Owner.liveAlerts).
 */
async function tell(ownerId: string, flow: string, text: (t: ReturnType<typeof makeT>) => string): Promise<void> {
  try {
    const o = await db.owner.findUnique({ where: { id: ownerId }, select: { liveAlerts: true, language: true } });
    if (!o?.liveAlerts) return;
    await inFlow(flow, () => alertOwner(ownerId, text(makeT((o.language ?? "en") as Lang))));
  } catch (e) {
    console.error("Live money alert not sent:", (e as Error).message);
  }
}

export const tellExpense = (ownerId: string, who: string, amount: number, what: string, paidBy: string) =>
  tell(ownerId, "owner-expense", (t) => t(paidBy === "CASH" ? "mnLiveExpense" : "mnLiveExpenseOther", { name: who.split(" ")[0], amt: rupees(amount), what }));

export async function tellCash(ownerId: string, staffId: string, who: string, amount: number, tenant: string): Promise<void> {
  const held = (await caretakerCash(ownerId, today()).catch(() => [])).find((h) => h.staffId === staffId)?.amount ?? amount;
  await tell(ownerId, "owner-cash", (t) => t("mnLiveCash", { name: who.split(" ")[0], amt: rupees(amount), tenant, held: rupees(held) }));
}
