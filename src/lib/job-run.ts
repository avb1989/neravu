import "server-only";
import { db } from "./db";

/** The daily jobs, with when they run in India time (vercel.json holds the same times in UTC). */
export const JOBS = [
  { name: "care/morning", when: "7:30 AM", what: "Caretakers' jobs, owner money nudges" },
  { name: "reminders", when: "9:00 AM", what: "Rent reminders, move-out reminders" },
  { name: "bills", when: "9:30 AM", what: "Reminders for bills due soon or late" },
  { name: "billing", when: "9:45 AM", what: "Payment reminders to owners (Neravu bill)" },
  { name: "tips", when: "10:00 AM", what: "PG tip alerts for owners and managers" },
  { name: "care/evening", when: "5:30 PM", what: "What is left today" },
  { name: "care/report", when: "7:30 PM", what: "Owner's daily report" },
  { name: "care/night", when: "9:00 PM", what: "Cash book reminder" },
] as const;

/** Remember how a job's run went. Never throws: a failed write must not fail the job. */
export async function recordRun(name: string, ok: boolean, detail: string): Promise<void> {
  const now = new Date();
  await db.jobRun
    .upsert({
      where: { name },
      create: { name, lastAt: now, ok, detail: detail.slice(0, 300), lastOkAt: ok ? now : null },
      update: { lastAt: now, ok, detail: detail.slice(0, 300), ...(ok ? { lastOkAt: now } : {}) },
    })
    .catch(() => undefined);
}
