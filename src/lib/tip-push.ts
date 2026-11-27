import "server-only";
import { db } from "./db";
import { rupees } from "./format";
import type { MsgKey } from "./i18n";
import { notifyTeam, pushConfigured } from "./notify";
import { ownerTips } from "./tips-server";
import { pickTips, tipKind, tipVars, TIP_PUSH_VARIANTS } from "./tip-push-rules";

/**
 * PG tips as phone alerts for the owner and the managers. Only the big and medium tips, never the examples, never one the owner chose "Not now" on.
 * Each tip comes back at most every 3 days, in different words each time, and says only the conclusion: no names, no figures behind it (those are on the Tips page).
 * At most 2 tips go to one owner on a day, so a PG with many tips gets them one after the other, not all at once.
 */
export async function sendTipPushes(now = new Date()): Promise<{ owners: number; sent: number }> {
  if (!(await pushConfigured())) return { owners: 0, sent: 0 };
  // Only owners who have at least one phone that agreed to alerts: no need to work out tips for the rest.
  const subs = await db.pushSubscription.findMany({ where: { audience: "TEAM" }, select: { ownerId: true, staffId: true } });
  const owners = new Map<string, { owner: boolean; staffIds: Set<string> }>();
  for (const s of subs) {
    const o = owners.get(s.ownerId) ?? { owner: false, staffIds: new Set<string>() };
    if (s.staffId) o.staffIds.add(s.staffId);
    else o.owner = true;
    owners.set(s.ownerId, o);
  }
  let reached = 0;
  let sent = 0;
  for (const [ownerId, who] of owners) {
    try {
      const managers = who.staffIds.size ? await db.staff.count({ where: { id: { in: [...who.staffIds] }, active: true, roles: { contains: "MANAGER" } } }) : 0;
      if (!who.owner && !managers) continue;
      const [tips, last] = await Promise.all([ownerTips(ownerId, now), db.tipPush.findMany({ where: { ownerId }, select: { tipId: true, lastAt: true, sends: true } })]);
      const chosen = pickTips(tips, new Map(last.map((l) => [l.tipId, l])), now);
      if (!chosen.length) continue;
      reached++;
      for (const c of chosen) {
        const r = await notifyTeam({
          ownerId,
          flow: "tip",
          ownerAndManagers: true,
          email: false,
          path: "/tips",
          text: (t) => {
            const v = tipVars(c.tip);
            return t(`tpPush_${tipKind(c.tip.id)}_${(c.sends % TIP_PUSH_VARIANTS) + 1}` as MsgKey, { amt: v.money ? rupees(v.money) : "", city: v.city ?? "" });
          },
        });
        // Counted only when a phone really got it; otherwise it is tried again tomorrow.
        if (r.pushed > 0) {
          await db.tipPush.upsert({
            where: { ownerId_tipId: { ownerId, tipId: c.tip.id } },
            create: { ownerId, tipId: c.tip.id, lastAt: now, sends: 1 },
            update: { lastAt: now, sends: { increment: 1 } },
          });
          sent++;
        }
      }
    } catch (e) {
      console.error(`Tip alerts for ${ownerId} failed:`, (e as Error).message);
    }
  }
  return { owners: reached, sent };
}
