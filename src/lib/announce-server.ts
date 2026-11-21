import { makeT } from "./i18n";
import type { Lang } from "./i18n/core";
import { announcementTextWith, type Announcement } from "./announce";

/** The announcement text in one language (the tenant's), from the whole catalogue. */
export function announcementText(kind: Announcement, lang: Lang, o: { pg: string; when: string; note: string }): string {
  return announcementTextWith(makeT(lang), kind, o);
}
