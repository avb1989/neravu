import "server-only";
import { db } from "./db";
import { sendList } from "./whatsapp";
import type { TFn } from "./i18n";

/** WhatsApp shows at most 10 rows in a list. */
const MAX_ROWS = 10;

export type PropChoice = { id: string; name: string };

/**
 * Which PG is this for? Only asked when the owner has more than one. The one this person used last (for a bill or a problem sent on
 * WhatsApp) comes first, so the usual answer is the top row. With one PG the answer is that PG and nothing is asked.
 */
export async function propertyChoices(ownerId: string, staffId: string | null): Promise<{ list: PropChoice[]; last: string | null }> {
  const [list, lastRow] = await Promise.all([
    db.property.findMany({ where: { ownerId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.expense.findFirst({ where: { ownerId, source: "WHATSAPP", addedByStaffId: staffId, propertyId: { not: null } }, orderBy: { createdAt: "desc" }, select: { propertyId: true } }),
  ]);
  const last = lastRow?.propertyId && list.some((p) => p.id === lastRow.propertyId) ? lastRow.propertyId : null;
  const sorted = last ? [...list.filter((p) => p.id === last), ...list.filter((p) => p.id !== last)] : list;
  return { list: sorted.slice(0, MAX_ROWS), last };
}

/** Send the list of PGs. A row's id is `${prefix}_${index}`; the order is kept on the waiting message so the index means the same PG later. */
export async function askProperty(to: string, t: TFn, prefix: string, list: PropChoice[], last: string | null) {
  return sendList(
    to,
    t("wpAsk"),
    t("wcChoose"),
    list.map((p, i) => ({ id: `${prefix}_${i}`, title: p.name.slice(0, 24), description: p.name.length > 24 ? p.name.slice(0, 72) : p.id === last ? t("wpLast") : undefined })),
  );
}

/** The PG at this row, if it is still one of this owner's. */
export async function propertyAt(ownerId: string, options: string[] | undefined, i: number): Promise<PropChoice | null> {
  const id = options?.[i];
  if (!id) return null;
  return db.property.findFirst({ where: { id, ownerId }, select: { id: true, name: true } });
}
