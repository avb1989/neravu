import "server-only";
import { db } from "./db";
import { rewardReferral } from "./neravu-billing";
import { notifyTeam } from "./notify";

/** A friend's first payment to Neravu is confirmed: reward whoever brought them and tell that owner (alert on phone, and email). Never throws. */
export async function rewardAndTell(friendId: string, opts: { invoiceId?: string; manual?: boolean } = {}): Promise<void> {
  try {
    const r = await rewardReferral(friendId, opts);
    if (!r || "blocked" in r || r.days < 1) return;
    const friend = await db.owner.findUnique({ where: { id: friendId }, select: { name: true } });
    const first = (friend?.name ?? "").split(" ")[0] || "Your friend";
    await notifyTeam({
      ownerId: r.referrerId,
      flow: "referral",
      ownerAndManagers: true,
      path: "/billing",
      text: (t) => t("refWonAlert", { name: first, n: r.days }),
    });
  } catch (e) {
    console.error("Referral reward failed:", (e as Error).message);
  }
}
