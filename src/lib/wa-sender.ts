import "server-only";
import { db } from "./db";
import { asLang, type Lang } from "./i18n";
import { phoneKey } from "./join";

// The trace of a message is kept in memory while it is handled and written once at the end: a write per step (each one a read and an
// update) used to sit in front of the reply the person is waiting for.
const trace = new Map<string, string[]>();
const latest = new Map<string, string>();

/** Start collecting the steps of one incoming message. */
export function traceBegin(id: string, from: string) {
  trace.set(id, []);
  latest.set(from, id);
}

/** Write the collected steps in one go. Call it once the reply has gone out. */
export async function traceFlush(id: string, from: string) {
  const parts = trace.get(id);
  trace.delete(id);
  if (latest.get(from) === id) latest.delete(from);
  if (!parts?.length) return;
  try {
    const row = await db.waInbound.findUnique({ where: { id }, select: { trace: true } });
    const next = `${row?.trace ? row.trace + " > " : ""}${parts.join(" > ")}`.slice(-900);
    await db.waInbound.update({ where: { id }, data: { trace: next } });
  } catch {
    /* ignore */
  }
}

/** Append a step to this message's trace (shown in the WhatsApp check). Best effort: never breaks the flow. */
export async function step(id: string, text: string) {
  const mine = trace.get(id);
  if (mine) {
    mine.push(text);
    return;
  }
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
  const id = latest.get(from);
  if (id && trace.has(id)) {
    trace.get(id)!.push(text);
    return;
  }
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


const DAILY_LIMIT = 100; // photos and messages read per PG per day, to cap reading costs

/** Photos and messages read per PG per day, to cap reading costs. */
export async function underLimit(ownerId: string) {
  const since = new Date(Date.now() - 86400_000);
  const [bills, care] = await Promise.all([
    db.pendingExpense.count({ where: { ownerId, createdAt: { gte: since } } }),
    db.pendingCare.count({ where: { ownerId, createdAt: { gte: since } } }),
  ]);
  return bills + care < DAILY_LIMIT;
}
