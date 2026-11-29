/**
 * Where a tapped alert takes a tenant: the tile of My PG that the message is about. The tile is the part after the # in the link, and My PG opens it
 * on arrival (and when the page is already open).
 */
export const TILE_OF_FLOW: Record<string, string> = {
  "rent-reminder": "pay",
  "not-found": "pay",
  "not-received": "pay",
  receipt: "receipts",
  "refund-paid": "deposit",
  "moveout-reminder": "leave",
  "agreement-changed": "agreement",
  "repair-updates": "problem",
  announcement: "notices",
};

/** The My PG link with its tile added, when the message belongs to one and the link does not already name one. Other links are left as they are. */
export function withTile(flow: string, url: string | undefined): string | undefined {
  const tile = TILE_OF_FLOW[flow];
  if (!url || !tile || url.includes("#") || !url.includes("/pay/")) return url;
  return `${url}#${tile}`;
}
