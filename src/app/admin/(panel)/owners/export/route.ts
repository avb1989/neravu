import { db } from "@/lib/db";
import { adminLog, requireAdmin } from "@/lib/admin-auth";
import { ownerUsage } from "@/lib/admin-stats";
import { ownerCode } from "@/lib/ids";

/** All owners as a spreadsheet. A cell that starts with = + - or @ is prefixed so a spreadsheet never runs it as a formula. */
const cell = (v: unknown) => {
  const s = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET() {
  await requireAdmin();
  const [owners, usage] = await Promise.all([
    db.owner.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, ownerNo: true, name: true, businessName: true, phone: true, email: true, createdAt: true, lastLoginAt: true, adminStage: true, onboardedBy: true, blockedAt: true } }),
    ownerUsage(),
  ]);
  const head = ["id", "name", "pg_name", "phone", "email", "signed_up", "last_sign_in", "stage", "onboarded_by", "paused", "properties", "beds", "tenants", "caretakers", "payments", "rent_30_days", "expenses", "reminders"];
  const rows = owners.map((o) => {
    const u = usage(o.id);
    return [ownerCode(o.ownerNo), o.name, o.businessName, o.phone, o.email, o.createdAt.toISOString().slice(0, 10), o.lastLoginAt?.toISOString().slice(0, 10), o.adminStage, o.onboardedBy, o.blockedAt ? "yes" : "", u.properties, u.beds, u.tenants, u.staff, u.payments, u.paid30, u.expenses, u.reminders];
  });
  await adminLog("owners.export", null, `${rows.length} owners`);
  const csv = [head, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  return new Response("﻿" + csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="neravu-owners.csv"', "Cache-Control": "no-store" } });
}
