import "server-only";
import { db } from "./db";
import { addDays, today } from "./dates";
import { fmtDate, rupees } from "./format";
import { asLang, makeT } from "./i18n";
import { appOrigin } from "./url";
import { inWindow } from "./wa-care";
import { sendTemplate, sendText, templateNames, whatsappConfigured } from "./whatsapp";
import { waNumber } from "./whatsapp-utils";
import { inFlow } from "./wa-flow-context";

/**
 * A bed is coming free (a tenant on notice, leaving within 60 days): tell the people who enquired for that PG in
 * the last 60 days and are still open (not Won or Lost). Each lead hears about each bed once, and at most one
 * message a day. In the owner's language, through the approved announcement template (or a normal message
 * if they wrote to the number in the last 24 hours). Logged as "Lead".
 */
export async function tellLeadsAboutBeds(asOf: Date = today()): Promise<number> {
  return inFlow("lead-beds", async () => {
  if (!whatsappConfigured()) return 0;
  const leaving = await db.tenant.findMany({
    where: { status: "NOTICE", moveOutDate: { gt: asOf, lte: addDays(asOf, 60) }, bedId: { not: null } },
    select: {
      id: true,
      ownerId: true,
      propertyId: true,
      moveOutDate: true,
      bed: { select: { room: { select: { sharing: true, rent: true } } } },
      property: { select: { id: true, name: true } },
      owner: { select: { language: true, phone: true, businessName: true, name: true, _count: { select: { properties: true } } } },
    },
    orderBy: { moveOutDate: "asc" },
  });
  const origin = await appOrigin().catch(() => (process.env.APP_URL ?? "").replace(/\/$/, ""));
  const toldToday = new Set<string>();
  let sent = 0;
  for (const b of leaving) {
    if (!b.bed || !b.moveOutDate) continue;
    const leads = await db.lead.findMany({
      where: {
        ownerId: b.ownerId,
        status: { in: ["NEW", "CONTACTED", "VISIT"] },
        createdAt: { gte: addDays(asOf, -60) },
        // An enquiry for this PG, or (one-PG owners) one that was not tied to a PG.
        OR: [{ propertyId: b.propertyId }, ...(b.owner._count.properties === 1 ? [{ propertyId: null }] : [])],
      },
      select: { id: true, name: true, phone: true },
      take: 30,
    });
    const lang = asLang(b.owner.language);
    const t = makeT(lang);
    const pg = b.property.name || b.owner.businessName || b.owner.name;
    const sharing = b.bed.room.sharing === 1 ? t("single") : t("sharingN", { n: b.bed.room.sharing });
    for (const l of leads) {
      if (toldToday.has(l.id)) continue;
      try {
        await db.careNotice.create({ data: { key: `leadbed:${l.id}:${b.id}` } });
      } catch {
        continue; // already told about this bed
      }
      const msg = t("ldBedSoon", { pg, date: fmtDate(b.moveOutDate, lang), sharing, rent: rupees(b.bed.room.rent), phone: b.owner.phone ?? "-", url: `${origin}/enquire/${b.property.id}` });
      const res = (await inWindow(l.phone))
        ? await sendText(waNumber(l.phone) ?? l.phone, msg)
        : await sendTemplate({ phone: l.phone, template: templateNames().announcement, language: lang, params: [l.name.split(" ")[0], msg] });
      await db.reminderLog.create({ data: { ownerId: b.ownerId, kind: "LEAD", status: res.ok ? "SENT" : "FAILED", detail: res.ok ? `${l.name}: ${msg}`.slice(0, 200) : res.detail.slice(0, 200) } });
      toldToday.add(l.id);
      if (res.ok) sent++;
    }
  }
  return sent;
  });
}
