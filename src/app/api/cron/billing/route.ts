import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendBillingReminders } from "@/lib/billing-remind";
import { recordRun } from "@/lib/job-run";

export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Once a day, morning: payment reminders to owners whose Neravu time is ending or has ended. Called by Vercel Cron (see vercel.json). */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) {
    await recordRun("billing", false, "CRON_SECRET is not set");
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  try {
    const r = await sendBillingReminders();
    await recordRun("billing", true, `${r.owners} owners checked, ${r.sent} payment reminders sent`);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    await recordRun("billing", false, `Failed: ${(e as Error).message}`);
    throw e;
  }
}
