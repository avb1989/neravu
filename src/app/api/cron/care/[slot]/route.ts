import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runCare, type Slot } from "@/lib/care-daily";
import { whatsappConfigured } from "@/lib/whatsapp";
import { recordRun } from "@/lib/job-run";

export const maxDuration = 300;

const SLOTS: Slot[] = ["morning", "evening", "report", "night"];

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Daily care messages, called by Vercel Cron (see vercel.json): morning list of jobs and alerts (~8 AM),
 * what is left (~6 PM), and the owner's care report (~8 PM). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request, ctx: { params: Promise<{ slot: string }> }) {
  const { slot } = await ctx.params;
  const job = `care/${slot}`;
  if (!process.env.CRON_SECRET) {
    if (SLOTS.includes(slot as Slot)) await recordRun(job, false, "CRON_SECRET is not set");
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  }
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  if (!SLOTS.includes(slot as Slot)) return NextResponse.json({ error: "unknown slot" }, { status: 404 });
  if (!whatsappConfigured()) {
    await recordRun(job, true, "Skipped: WhatsApp is not connected");
    return NextResponse.json({ ok: true, skipped: "WhatsApp is not connected" });
  }
  try {
    const r = await runCare(slot as Slot);
    await recordRun(job, true, `${r.owners} owners, ${r.sent} messages sent`);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    await recordRun(job, false, `Failed: ${(e as Error).message}`);
    throw e;
  }
}
