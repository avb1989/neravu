import "server-only";
import { db } from "./db";
import { cashWithStaff } from "./cash";
import { tenantBalances } from "./ledger";
import { rupees, fmtDate } from "./format";
import type { Lang } from "./i18n";

/**
 * What needs a person's action right now, for the notification tray. Worked out fresh from the records each time, so
 * a note goes away by itself the moment the thing it asks for is done. Texts (the line and the spoken instruction) are
 * looked up on the screen in the language chosen at that moment, from `ntTitle_<kind>` and `ntSay_<kind>`.
 */
export type NoteKind = "CLAIM" | "COMPLAINT" | "NOTICE" | "DEPOSIT" | "CASH_OWNER" | "CASH_STAFF" | "OVERDUE" | "BANK_UNCHECKED" | "RECEIPTS";
export type Note = { id: string; kind: NoteKind; href: string; params: Record<string, string> };

const MAX_EACH = 5;

export async function buildNotifications(o: { ownerId: string; isOwner: boolean; staffId?: string; lang: Lang }): Promise<Note[]> {
  const { ownerId, isOwner, staffId, lang } = o;
  const notes: Note[] = [];

  const [complaints, deposits] = await Promise.all([
    db.complaint.findMany({ where: { ownerId, status: "OPEN" }, orderBy: { createdAt: "asc" }, take: MAX_EACH, select: { id: true, title: true, tenant: { select: { name: true } } } }),
    db.tenantRequest.findMany({ where: { ownerId, kind: "DEPOSIT", status: "PENDING" }, orderBy: { createdAt: "asc" }, take: MAX_EACH, select: { id: true, tenantId: true, tenant: { select: { name: true } } } }),
  ]);

  if (isOwner) {
    const claims = await db.paymentClaim.findMany({ where: { ownerId, status: "PENDING" }, orderBy: { createdAt: "asc" }, take: MAX_EACH, include: { tenant: { select: { name: true } } } });
    for (const c of claims) {
      const exact = `${rupees(c.amount)}${c.paise ? `.${String(c.paise).padStart(2, "0")}` : ""}`;
      notes.push({ id: `claim:${c.id}`, kind: "CLAIM", href: "/dashboard", params: { name: c.tenant.name, amt: exact } });
    }
  }
  for (const c of complaints) notes.push({ id: `complaint:${c.id}`, kind: "COMPLAINT", href: "/complaints", params: { name: c.tenant?.name ?? "", title: c.title.slice(0, 80) } });
  for (const d of deposits) notes.push({ id: `deposit:${d.id}`, kind: "DEPOSIT", href: `/tenants/${d.tenantId}`, params: { name: d.tenant.name } });

  if (isOwner) {
    const notices = await db.tenantRequest.findMany({ where: { ownerId, kind: "NOTICE", status: "PENDING" }, orderBy: { createdAt: "asc" }, take: MAX_EACH, include: { tenant: { select: { name: true } } } });
    for (const n of notices) notes.push({ id: `notice:${n.id}`, kind: "NOTICE", href: `/tenants/${n.tenantId}`, params: { name: n.tenant.name, date: n.date ? fmtDate(n.date, lang) : "" } });

    for (const c of await cashWithStaff(ownerId)) notes.push({ id: `cash:${c.staffId}`, kind: "CASH_OWNER", href: "/staff", params: { name: c.name, amt: rupees(c.amount) } });

    const bal = [...(await tenantBalances(ownerId)).values()].filter((b) => b.outstanding > 0 && b.overdueDays > 0);
    if (bal.length) notes.push({ id: "overdue", kind: "OVERDUE", href: "/reminders", params: { n: String(bal.length), amt: rupees(bal.reduce((s, b) => s + b.outstanding, 0)) } });

    // UPI payments the owner has not yet compared with the bank statement, and receipts waiting for the bank to confirm.
    const upi = { tenant: { ownerId }, method: "UPI", amount: { gt: 0 }, OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] };
    const [unchecked, receipts] = await Promise.all([
      db.payment.count({ where: { ...upi, bankStatus: null } }),
      db.payment.count({ where: { tenant: { ownerId }, amount: { gt: 0 }, bankStatus: { in: ["MATCHED", "MORE"] }, receiptAt: null } }),
    ]);
    if (unchecked > 0) notes.push({ id: "bank", kind: "BANK_UNCHECKED", href: "/payments", params: { n: String(unchecked) } });
    if (receipts > 0) notes.push({ id: "receipts", kind: "RECEIPTS", href: "/payments", params: { n: String(receipts) } });
  } else if (staffId) {
    for (const c of await cashWithStaff(ownerId, staffId)) notes.push({ id: `cash:${c.staffId}`, kind: "CASH_STAFF", href: "/payments", params: { amt: rupees(c.amount) } });
  }
  return notes;
}
