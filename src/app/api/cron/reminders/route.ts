import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ownerSelect, runForOwner } from "@/lib/auto-reminders";
import { whatsappConfigured } from "@/lib/whatsapp";
import { recordRun } from "@/lib/job-run";
import { moveOutReminders } from "@/lib/moveout-reminders";
import { tellLeadsAboutBeds } from "@/lib/lead-beds";

export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Called once a day by Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) {
    await recordRun("reminders", false, "CRON_SECRET is not set");
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  if (!whatsappConfigured()) {
    await recordRun("reminders", true, "Skipped: WhatsApp is not connected");
    return NextResponse.json({ ok: true, skipped: "WhatsApp is not connected" });
  }
  // Tenants leaving in two days: a reminder, whatever the owner's rent-reminder setting.
  const moveOuts = await moveOutReminders().catch((e) => {
    console.error("Move-out reminders failed:", (e as Error).message);
    return 0;
  });
  // Beds coming free: tell recent enquiries for that PG.
  const leadsTold = await tellLeadsAboutBeds().catch((e) => {
    console.error("Lead bed messages failed:", (e as Error).message);
    return 0;
  });

  const owners = await db.owner.findMany({ where: { autoReminders: true }, select: ownerSelect });
  const results: Record<string, unknown> = {};
  let sent = 0;
  for (const o of owners) {
    try {
      const r = await runForOwner(o);
      sent += r.sent;
      results[o.id] = r;
    } catch (e) {
      console.error("Auto reminders failed for one owner:", (e as Error).message);
      results[o.id] = { error: "failed" };
    }
  }
  const failed = Object.values(results).filter((r) => (r as { error?: string })?.error).length;
  await recordRun("reminders", failed === 0, `${owners.length} owners, ${sent} rent reminders, ${moveOuts} move-out reminders, ${leadsTold} leads told about beds${failed ? `, ${failed} owners failed` : ""}`);
  return NextResponse.json({ ok: true, owners: owners.length, sent, moveOuts });
}
