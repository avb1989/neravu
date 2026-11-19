import "server-only";
import { db } from "./db";
import { today } from "./dates";
import { fmtDate } from "./format";
import { asLang, makeT, type Lang, type TFn } from "./i18n";
import { earliestMoveOut } from "./notice";
import { alertOwner } from "./wa-care";
import { inFlow } from "./wa-flow-context";

export type EarlyLeave = { moveOut: Date; earliest: Date; days: number; reason: string };

/**
 * Is this move-out date allowed? On or after today + the notice period, yes. Earlier is allowed only when the person
 * ticked "Leave earlier than the notice period" and wrote a reason. Returns an error text, or the early-leave details
 * to pass to recordEarlyLeave once the move-out is saved (null when it is within the notice period).
 */
export function noticeGate(
  noticeDays: number,
  date: Date,
  fd: FormData,
  t: TFn,
  lang: Lang = "en",
  /** `earliest` replaces today + notice days; `onNotice`: the tenant already gave notice for that date */
  opts: { earliest?: Date; onNotice?: boolean } = {},
): { error: string } | { early: EarlyLeave | null } {
  const earliest = opts.earliest ?? earliestMoveOut(noticeDays, today());
  if (date >= earliest) return { early: null };
  if (fd.get("early") !== "on") {
    return { error: opts.onNotice ? t("errLeaveBeforeNotice", { date: fmtDate(earliest, lang) }) : t("errNoticeEarly", { date: fmtDate(earliest, lang), n: noticeDays }) };
  }
  const reason = String(fd.get("earlyReason") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (reason.length < 3) return { error: t("errNoticeReason") };
  return { early: { moveOut: date, earliest, days: noticeDays, reason } };
}

/** Keep the reason on the tenant's record and tell the owner on WhatsApp. Never throws. */
export async function recordEarlyLeave(ownerId: string, tenantId: string, tenantName: string, byName: string, e: EarlyLeave): Promise<void> {
  return inFlow("owner-early-leave", async () => {
  try {
    await db.noticeOverride.create({ data: { ownerId, tenantId, moveOut: e.moveOut, earliest: e.earliest, days: e.days, reason: e.reason, byName } });
    const o = await db.owner.findUnique({ where: { id: ownerId }, select: { language: true } });
    const lang = asLang(o?.language);
    const t = makeT(lang);
    const text = t("ovAlert", { by: byName, name: tenantName, date: fmtDate(e.moveOut, lang), n: e.days, earliest: fmtDate(e.earliest, lang), reason: e.reason }).replace(/[\r\n\t]+/g, " ");
    await alertOwner(ownerId, text);
  } catch (err) {
    console.error("Early move-out record failed:", (err as Error).message);
  }
  });
}
