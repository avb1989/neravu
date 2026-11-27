import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendBillReminders } from "@/lib/bill-remind";
import { recordRun } from "@/lib/job-run";

export const maxDuration = 300;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Once a day, mid-morning: reminders for bills due soon or late (the owner's bills page). Called by Vercel Cron (see vercel.json). */
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) {
    await recordRun("bills", false, "CRON_SECRET is not set");
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  try {
    const r = await sendBillReminders();
    await recordRun("bills", true, `${r.owners} owners, ${r.sent} bill reminders sent`);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    await recordRun("bills", false, `Failed: ${(e as Error).message}`);
    throw e;
  }
}
