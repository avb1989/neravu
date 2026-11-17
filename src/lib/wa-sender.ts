import "server-only";
import { db } from "./db";
import { asLang, type Lang } from "./i18n";
import { phoneKey } from "./join";

/** Append a step to this message's trace (shown in the WhatsApp check). Best effort: never breaks the flow. */
export async function step(id: string, text: string) {
  try {
    const row = await db.waInbound.findUnique({ where: { id }, select: { trace: true } });
    const next = `${row?.trace ? row.trace + " > " : ""}${text}`.slice(-900);
    await db.waInbound.update({ where: { id }, data: { trace: next } });
  } catch {
    /* ignore */
  }
}

/** Append a step to the latest message from this number: for answers (Yes / No taps) handled after the message itself. */
export async function stepLast(from: string, text: string) {
  try {
    const row = await db.waInbound.findFirst({ where: { waFrom: from }, orderBy: { createdAt: "desc" }, select: { id: true } });
    if (row) await step(row.id, text);
  } catch {
    /* ignore */
  }
}

/** For the trace: did this expense get its bill photo? */
export async function photoNote(expenseId: string | null | undefined) {
  if (!expenseId) return "";
  const r = await db.expenseReceipt.findUnique({ where: { expenseId }, select: { expenseId: true } }).catch(() => null);
  return r ? " with bill photo" : " WITHOUT bill photo";
}

export type Sender = { ownerId: string; staffId: string | null; name: string; lang: Lang; pg: string };

/**
 * Who sent this? The owner whose sign-in mobile it is, else an active caretaker. The owner comes first:
 * while testing, one number can be both, and bills from the owner's phone should say "owner".
 */
export async function findSender(from: string): Promise<Sender | "unknown" | "ambiguous"> {
  const key = phoneKey(from);
  if (key.length < 10) return "unknown";
  const owner = await db.owner.findUnique({ where: { phoneKey: key }, select: { id: true, name: true, language: true, businessName: true } });
  if (owner) return { ownerId: owner.id, staffId: null, name: owner.name, lang: asLang(owner.language), pg: owner.businessName ?? owner.name };
  const staff = await db.staff.findUnique({
    where: { phone: key },
    include: { owner: { select: { id: true, language: true, businessName: true, name: true } } },
  });
  if (staff?.active) {
    return { ownerId: staff.ownerId, staffId: staff.id, name: staff.name, lang: asLang(staff.owner.language), pg: staff.owner.businessName ?? staff.owner.name };
  }
  // Owners from before sign-in by mobile, whose number could not be made their sign-in.
  const owners = (
    await db.owner.findMany({
      where: { phoneKey: null, phone: { contains: key.slice(-4) } },
      select: { id: true, name: true, phone: true, language: true, businessName: true },
    })
  ).filter((o) => o.phone && phoneKey(o.phone) === key);
  if (owners.length > 1) return "ambiguous";
  if (owners.length === 0) return "unknown";
  const o = owners[0];
  return { ownerId: o.id, staffId: null, name: o.name, lang: asLang(o.language), pg: o.businessName ?? o.name };
}

