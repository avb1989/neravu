/** Repairs: three states, set by what people do, never by a dropdown. */
export const REPAIR_STATUSES = ["OPEN", "FIXER_ASSIGNED", "CLOSED"] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

/** The expense category every repair bill goes under. */
export const REPAIR_CATEGORY = "Repairs & maintenance";

/** After this many days with the fixer and no amount entered, the board shows a small "waiting" flag. Nothing changes by itself. */
export const WAITING_DAYS = 3;

export const isOpen = (status: string) => status !== "CLOSED";

/** Whole days since a date (0 for today). */
export function daysSince(d: Date | null | undefined, now: Date = new Date()): number {
  if (!d) return 0;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86_400_000));
}

/** The text a fixer receives: what the tenant wrote, as it is, plus where and a link. No tenant name or number. */
export function shareText(o: { pg: string; room: string | null; title: string; details: string | null; link: string; template: (v: { pg: string; place: string; what: string; link: string }) => string; placeTemplate: (n: string) => string }): string {
  const what = [o.title.trim(), (o.details ?? "").trim()].filter(Boolean).join(". ");
  return o.template({ pg: o.pg, place: o.room ? o.placeTemplate(o.room) : "", what, link: o.link });
}

/** A wa.me link that opens the staff member's own WhatsApp with the message ready to send. */
export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "");
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}
