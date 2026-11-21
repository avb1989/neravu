import type { MsgKey } from "./i18n/messages";
import type { TFn } from "./i18n/core";

export const ANNOUNCEMENTS = ["WATER", "POWER", "PEST", "TANK", "NOTICE", "OWN"] as const;
export type Announcement = (typeof ANNOUNCEMENTS)[number];

/** The announcement text through a translate function (the screen's own, or one for another language). `when` is free text ("Sunday 10 am - 1 pm"), `note` any extra line. */
export function announcementTextWith(t: TFn, kind: Announcement, o: { pg: string; when: string; note: string }): string {
  const base = t(`ann_${kind}` as MsgKey, { pg: o.pg, when: o.when.trim() || t("annSoon"), note: o.note.trim() });
  return base.replace(/\s+$/g, "").replace(/ {2,}/g, " ");
}
