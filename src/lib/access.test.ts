import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { CAPS } from "./permissions";

// This test is a safety net for caretaker access. Everything in the app is OWNER-ONLY unless it is on
// the lists below. If you add a page or action, it will be owner-only by default; if you deliberately
// open something to caretakers, add it here and think about what it shows.

const ROOT = join(process.cwd(), "src/app");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const rel = (p: string) => relative(ROOT, p).split("\\").join("/");
const read = (p: string) => readFileSync(p, "utf8");

/** Files allowed to call requireActor(): the pages and the layout caretakers may use. */
const ACTOR_FILES = new Set([
  "(app)/layout.tsx",
  "(app)/more/page.tsx",
  "(app)/dashboard/page.tsx",
  "(app)/tenants/page.tsx",
  "(app)/tenants/[id]/page.tsx",
  "(app)/payments/page.tsx",
  "(app)/payments/bank-check/page.tsx",
  "(app)/payments/[id]/receipt/page.tsx",
  "(app)/payments/[id]/receipt-image/route.ts",
  "(app)/payments/[id]/receipt-pdf/route.ts",
  "(app)/complaints/page.tsx",
  "(app)/leads/page.tsx",
  "(app)/expenses/page.tsx",
  "(app)/complaints/[id]/photo/route.ts",
  "(app)/complaints/[id]/update/[uid]/photo/route.ts",
  "(app)/complaints/[id]/audio/route.ts",
  "(app)/complaints/[id]/video/route.ts",
  "(app)/send/route.ts",
  "(app)/announce/page.tsx",
  "(app)/jobs/page.tsx",
  "actions/jobs.ts",
  "actions/upkeep.ts",
  "(app)/maintenance/page.tsx",
  "(app)/maintenance/photo/[id]/route.ts",
  "(app)/maintenance/thing/[id]/page.tsx",
  "actions/maintenance.ts",
  "actions/care.ts",
  "(app)/expenses/[id]/page.tsx",
  "(app)/expenses/[id]/bill/route.ts",
  "(app)/tenants/[id]/settlement/page.tsx",
  "(app)/payments/[id]/proof/route.ts",
  "(app)/proof/[id]/route.ts",
  "actions/settlement.ts",
  "actions/tasks.ts",
  "(app)/reminders/page.tsx",
  "actions/payments.ts",
  "actions/reminders.ts",
  "actions/tenant-send.ts",
  "(app)/properties/[id]/page.tsx",
  "actions/complaints.ts",
  "actions/leads.ts",
  "actions/expenses.ts",
]);

/** Actions a caretaker may call. Anything else that changes data must use requireOwner(). */
const ACTOR_ACTIONS = new Set(["recordPayment", "collectFull", "markReminded", "remindTenantNow", "sendBillNow", "sendWelcomeNow", "sendSettlementNow", "createComplaint", "createLead", "setLeadStatus", "setLeadFollowUp", "createExpense", "jobDone", "jobLater", "resendReceipt", "serviceDone", "tickChecklist", "addChecklistPhoto", "addCareEntry", "addBillToEntry", "thingDone", "reportProblem", "problemFixed", "payRefund", "skipTask", "assignMaintenance", "addMaintenanceUpdate", "verifyMaintenanceCompletion"]);

/** Actions anyone may call without signing in (they protect themselves another way). */
const PUBLIC_ACTIONS = new Set([
  "signup", "startSignup", "finishSignup", "login", "logout", "claimPayment", "startOnlinePayment", "submitEnquiry", "submitJoin", "sendJoinEmailCode", "checkJoinEmailCode", "submitTenantComplaint", "requestLeave", "requestDeposit",
  "requestPasswordReset", "resetPassword", "resendVerification", "verifyEmailToken", "sendVerificationEmail",
  // Sign-up step two: the waiting sign-up is found by a cookie and the emailed code; wrong tries and new-code requests are limited.
  "verifySignupCode", "resendSignupCode", "cancelSignup",
  "setLanguage", "setTextSize", "uploadPaymentScreenshot",
  // Admin panel: sign-in has its own rate limit; sign-out only clears the admin cookie.
  "adminSignIn", "adminSignOut",
  // Tenant (My PG link): the secret token in the link is the key, and the query is tied to it.
  "tenantReopenRepair",
]);

/** API routes a signed-in caretaker may call. They return nothing stored in the database. */
const CARETAKER_ROUTES = new Set(["api/expenses/scan/route.ts", "api/care/scan/route.ts", "api/home-tiles/route.ts"]);

/** Pages under (app) with no check of their own: they only show static help text. */
const NO_CHECK_PAGES = new Set(["(app)/help/page.tsx"]);

describe("caretaker access", () => {
  const files = walk(ROOT).filter((p) => /\.(ts|tsx)$/.test(p));

  it("only the listed files may call requireActor()", () => {
    const using = files.filter((p) => /requireActor\(/.test(read(p))).map(rel);
    expect(using.filter((f) => !ACTOR_FILES.has(f))).toEqual([]);
  });

  it("every page and route under (app) checks who is signed in", () => {
    const targets = files.filter((p) => /^\(app\)\/.*(page\.tsx|route\.ts)$/.test(rel(p)));
    const missing = targets.filter((p) => {
      const f = rel(p);
      if (NO_CHECK_PAGES.has(f)) return false;
      return !/requireOwner\(|requireActor\(|requireCap(?:Actor)?\(/.test(read(p));
    });
    expect(missing.map(rel)).toEqual([]);
  });

  it("pages that caretakers may open hide their sensitive parts behind an owner check", () => {
    for (const f of ["(app)/tenants/[id]/page.tsx", "(app)/dashboard/page.tsx", "(app)/tenants/page.tsx", "(app)/expenses/page.tsx", "(app)/tenants/[id]/settlement/page.tsx"]) {
      expect(read(join(ROOT, f)), f).toMatch(/isOwner/);
    }
  });

  it("only the listed server actions may call requireActor(); all others require the owner", () => {
    const problems: string[] = [];
    for (const p of files.filter((x) => rel(x).startsWith("actions/"))) {
      const src = read(p);
      const re = /export async function (\w+)\b[\s\S]*?(?=\nexport (?:async )?function |\n*$)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const [block, name] = m;
        const usesActor = /requireActor\(/.test(block);
        const usesOwner = /requireOwner\(|requireCap(?:Actor)?\(|requireAdmin\(/.test(block);
        if (usesActor && !ACTOR_ACTIONS.has(name)) problems.push(`${rel(p)}:${name} lets caretakers in`);
        if (ACTOR_ACTIONS.has(name) && !usesActor) problems.push(`${rel(p)}:${name} should use requireActor`);
        if (!usesActor && !usesOwner && !PUBLIC_ACTIONS.has(name) && !/currentOwner\(|currentActor\(/.test(block)) problems.push(`${rel(p)}:${name} has no sign-in check`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("API routes that return data require the owner", () => {
    for (const p of files.filter((x) => /\/route\.ts$/.test(rel(x)) && !rel(x).startsWith("(app)/"))) {
      const src = read(p);
      const f = rel(p);
      if (f.startsWith("admin/")) {
        expect(/requireAdmin\(/.test(src), f).toBe(true);
        continue;
      }
      if (f.startsWith("api/webhooks/") || f.startsWith("api/cron/") || f.startsWith("api/inbound/")) continue; // signature / secret protected
      // The app's own wording in one language (the same text every page is drawn with). No one's data, so it is public and cached.
      if (f.startsWith("i18n/")) {
        expect(/dictFor\(/.test(src) && !/db\./.test(src), f).toBe(true);
        continue;
      }
      // A tenant's own page: the secret link (payToken) is the key, and the query must be tied to it.
      if (f.startsWith("(public)/pay/[token]/")) {
        expect(/payToken: token/.test(src), f).toBe(true);
        continue;
      }
      // A fixer opens the link from the WhatsApp message: the unguessable share token is the key, and the query is tied to it.
      if (f.startsWith("(public)/r/[token]/")) {
        expect(/shareToken: token/.test(src), f).toBe(true);
        continue;
      }
      // A phone signing up for alerts: a tenant's phone is known by the secret in their link, a team member's by the sign-in; the other two only act on the phone's own secret address. All are throttled.
      if (f.startsWith("api/push/")) {
        expect(/tooMany\(/.test(src), f).toBe(true);
        if (f === "api/push/subscribe/route.ts") expect(/currentActor\(/.test(src) && /payToken: body\.token/.test(src), f).toBe(true);
        continue;
      }
      // Reading a bill photo returns only what is on the photo, so caretakers may use it.
      if (CARETAKER_ROUTES.has(f)) {
        expect(/currentActor\(/.test(src), f).toBe(true);
        continue;
      }
      expect(/currentOwner\(|requireOwner\(|requireCap(?:Actor)?\(/.test(src), f).toBe(true);
    }
  });
});

describe("admin panel access", () => {
  const files = walk(ROOT).filter((p) => /\.(ts|tsx)$/.test(p));
  it("the panel layout checks the admin sign-in, and no page under it is reachable outside that layout", () => {
    expect(read(join(ROOT, "admin/(panel)/layout.tsx"))).toMatch(/requireAdmin\(/);
    const outside = files.map(rel).filter((f) => f.startsWith("admin/") && /(page\.tsx|route\.ts)$/.test(f) && !f.startsWith("admin/(panel)/") && f !== "admin/login/page.tsx");
    expect(outside).toEqual([]);
  });
  it("every admin action except sign-in and sign-out checks the admin", () => {
    const src = read(join(ROOT, "actions/admin.ts"));
    const re = /export async function (\w+)\b[\s\S]*?(?=\nexport (?:async )?function |\n*$)/g;
    let m: RegExpExecArray | null;
    const bad: string[] = [];
    while ((m = re.exec(src))) if (!["adminSignIn", "adminSignOut"].includes(m[1]) && !/requireAdmin\(/.test(m[0])) bad.push(m[1]);
    expect(bad).toEqual([]);
  });
  it("owner and caretaker sessions are separate from the admin cookie", () => {
    expect(read(join(ROOT, "../lib/admin-auth.ts"))).toMatch(/neravu_admin/);
  });
});

describe("roles and capabilities", () => {
  const files = walk(ROOT).filter((p) => /\.(ts|tsx)$/.test(p));
  it("every requireCap() names a capability that exists", () => {
    const known = new Set<string>(CAPS);
    const bad: string[] = [];
    for (const p of files) {
      for (const m of read(p).matchAll(/requireCap(?:Actor)?\("([^"]+)"\)/g)) if (!known.has(m[1])) bad.push(`${rel(p)}: ${m[1]}`);
    }
    expect(bad).toEqual([]);
  });
  it("settings, payment set-up and approvals stay owner-only", () => {
    for (const f of ["actions/settings.ts", "actions/payment-settings.ts", "(app)/settings/page.tsx"]) {
      const src = readFileSync(join(ROOT, f), "utf8");
      expect(/requireCap/.test(src), f).toBe(false);
    }
  });
});

