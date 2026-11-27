import { db } from "@/lib/db";
import { Badge, Card } from "@/components/ui";
import { JOBS } from "@/lib/job-run";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin health" };

/** Settings that should be present. Only yes/no is shown, never a value. */
const SETTINGS: [string, string, boolean][] = [
  ["AUTH_SECRET", "Sign-in cookies", true],
  ["DATABASE_URL", "Database", true],
  ["ENCRYPTION_KEY", "Encrypts saved secrets", true],
  ["CRON_SECRET", "Protects daily jobs", true],
  ["APP_URL", "Links in messages", true],
  ["APP_TIMEZONE", "Day boundaries", false],
  ["ANTHROPIC_API_KEY", "Photo and voice reading", false],
  ["RESEND_API_KEY", "Email sending", false],
  ["EMAIL_FROM", "Email sender address", false],
  ["WHATSAPP_TOKEN", "WhatsApp messages", false],
  ["WHATSAPP_PHONE_NUMBER_ID", "WhatsApp number", false],
  ["NERAVU_RZP_KEY_ID", "Razorpay: what owners pay Neravu (key id)", false],
  ["NERAVU_RZP_KEY_SECRET", "Razorpay: what owners pay Neravu (key secret)", false],
  ["NERAVU_RZP_WEBHOOK_SECRET", "Razorpay: confirms owner payments", false],
  ["ADMIN_PASSWORD_HASH", "Admin password set in Vercel (else the starting one is in use)", false],
];

export default async function AdminHealth() {
  let dbOk = true;
  let migrations: { done: number; failed: string[] } | null = null;
  try {
    await db.$queryRaw`SELECT 1`;
    const m = await db.$queryRaw<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`;
    migrations = { done: m.filter((x) => x.finished_at).length, failed: m.filter((x) => !x.finished_at && !x.rolled_back_at).map((x) => x.migration_name) };
  } catch {
    dbOk = migrations !== null;
  }
  const [lastPay, lastLogin, lastLog] = await Promise.all([
    db.payment.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }).catch(() => null),
    db.owner.findFirst({ where: { lastLoginAt: { not: null } }, orderBy: { lastLoginAt: "desc" }, select: { lastLoginAt: true } }).catch(() => null),
    db.adminLog.findFirst({ orderBy: { at: "desc" }, select: { at: true } }).catch(() => null),
  ]);
  const t = (d?: Date | null) => (d ? d.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "never");
  const runs = new Map((await db.jobRun.findMany().catch(() => [])).map((r) => [r.name, r]));
  // India time, for reading on a phone.
  const ist = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const DAY = 26 * 3600_000;
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-brand-900">Health</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Database">
          <p className="text-sm" data-testid="db-status">{dbOk ? <Badge tone="green">connected</Badge> : <Badge tone="red">not reachable</Badge>}</p>
          {migrations && (
            <p className="mt-2 text-sm">{migrations.done} updates applied{migrations.failed.length ? <span className="text-danger"> · stuck: {migrations.failed.join(", ")}</span> : ", none stuck"}</p>
          )}
          <p className="mt-2 text-xs text-muted">Version {process.env.APP_VERSION ?? "n/a"} {process.env.APP_BUILT_AT ? `· built ${process.env.APP_BUILT_AT}` : ""}</p>
        </Card>
        <Card title="Latest activity">
          <ul className="space-y-1 text-sm">
            <li>Last payment recorded: {t(lastPay?.createdAt)}</li>
            <li>Last owner sign-in: {t(lastLogin?.lastLoginAt)}</li>
            <li>Last admin action: {t(lastLog?.at)}</li>
          </ul>
        </Card>
      </div>
      <Card title="Scheduled jobs">
        <ul className="divide-y divide-line text-sm" data-testid="jobs">
          {JOBS.map((j) => {
            const r = runs.get(j.name);
            const late = r && Date.now() - r.lastAt.getTime() > DAY;
            return (
              <li key={j.name} className="py-2" data-testid={`job-${j.name}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-brand-900">{j.when} · {j.what}</span>
                  {!r ? <Badge tone="amber">never ran</Badge> : !r.ok ? <Badge tone="red">failed</Badge> : late ? <Badge tone="amber">not run for a day</Badge> : <Badge tone="green">ok</Badge>}
                </div>
                <p className="text-xs text-muted">
                  {r ? `Last run ${ist(r.lastAt)} · ${r.detail ?? ""}` : "No run recorded yet"}
                  {r && !r.ok && r.lastOkAt ? ` · last good run ${ist(r.lastOkAt)}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Settings on the server">
        <ul className="divide-y divide-line text-sm" data-testid="settings">
          {SETTINGS.map(([k, why, must]) => {
            const set = !!process.env[k];
            return (
              <li key={k} className="flex items-center justify-between gap-3 py-2">
                <span><span className="font-mono text-xs">{k}</span> <span className="text-muted">· {why}</span></span>
                {set ? <Badge tone="green">set</Badge> : <Badge tone={must ? "red" : "amber"}>{must ? "missing" : "not set"}</Badge>}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
