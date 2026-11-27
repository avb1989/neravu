// "Back" should go to the page the person was just on, however they got there. The browser does not say how many in-app pages are behind the
// current one, so each in-app page is stamped with its place in the trail (`nvIdx`, kept in the history entry itself). A page opened fresh
// (a link from WhatsApp, a bookmark, a reload of a new tab) is 0: nothing in the app is behind it, and Back goes to the page's own parent instead.

/** The place in the trail for the page just shown. `stamped` is what the history entry already says; `last` is the place of the page before. */
export function nextNavIdx(stamped: unknown, last: number | null): number {
  if (typeof stamped === "number" && Number.isInteger(stamped) && stamped >= 0) return stamped; // going back or forward to a page already stamped
  return last === null ? 0 : last + 1; // the first page of the visit is 0; a newly opened page is one further on
}

/** Is there an in-app page behind the current one? */
export const hasPageBehind = (state: unknown): boolean => {
  const idx = (state as { nvIdx?: unknown } | null)?.nvIdx;
  return typeof idx === "number" && idx > 0;
};
