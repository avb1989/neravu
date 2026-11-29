import "server-only";
import { generateKeyPairSync } from "node:crypto";
import * as webpush from "web-push";
import { db } from "./db";
import { asLang, makeT, type Lang, type MsgKey, type TFn } from "./i18n";
import { appOrigin } from "./url";
import { payTokens } from "./paylink";
import { emailEnabled, sendEmail } from "./email";
import { tooManyKey } from "./throttle";
import { renderEmail, type EmailFact } from "./email-layout";
import { withTile } from "./push-target";

/**
 * The notification core. Anything Neravu tells a tenant (or tells the team about something a tenant did) goes through here: it is written down
 * ("Messages" in My PG) and sent as a push alert to every phone that agreed to alerts. WhatsApp (and soon email) work alongside it. Nothing here
 * ever throws: an alert that cannot be sent must not break the payment, the receipt or the repair it is about.
 */
type VapidKeys = { pub: string; priv: string };
let keys: VapidKeys | null = null;

const b64url = (b: Buffer) => b.toString("base64url");

/**
 * The keys that sign our alerts. Nobody has to make or paste them: the first time they are needed Neravu makes a pair and keeps it in the database,
 * and every server uses that same pair. (Keys set as VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY win, for anyone who wants to bring their own.)
 * Changing the keys later would stop every phone's alerts until the person turns them on again, so the saved pair is never replaced.
 */
export async function vapidKeys(): Promise<VapidKeys | null> {
  if (keys) return keys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return (keys = { pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY });
  try {
    const read = async () => {
      const rows = await db.appKey.findMany({ where: { name: { in: ["vapid-public", "vapid-private"] } } });
      const pub = rows.find((r) => r.name === "vapid-public")?.value;
      const priv = rows.find((r) => r.name === "vapid-private")?.value;
      return pub && priv ? { pub, priv } : null;
    };
    let found = await read();
    if (!found) {
      const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
      const pj = publicKey.export({ format: "jwk" });
      const kj = privateKey.export({ format: "jwk" });
      const pub = b64url(Buffer.concat([Buffer.from([4]), Buffer.from(pj.x!, "base64url"), Buffer.from(pj.y!, "base64url")]));
      await db.appKey.createMany({ data: [{ name: "vapid-public", value: pub }, { name: "vapid-private", value: kj.d! }], skipDuplicates: true });
      found = await read(); // if two servers raced, both read the pair that won
    }
    if (found) keys = found;
    return found;
  } catch {
    return null;
  }
}
export const pushConfigured = async () => !!(await vapidKeys());
export const vapidPublicKey = async () => (await vapidKeys())?.pub ?? "";

let ready = false;
async function setup(): Promise<boolean> {
  const k = await vapidKeys();
  if (!k) return false;
  if (!ready) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:hello@neravupg.com", k.pub, k.priv);
    ready = true;
  }
  return true;
}

/** The short title of each kind of message (the id in wa-flows.ts), in the person's language. */
const TITLE: Record<string, MsgKey> = {
  welcome: "ntWelcome",
  "rent-reminder": "ntRent",
  receipt: "ntReceipt",
  "not-found": "ntNotFound",
  "not-received": "ntNotReceived",
  "refund-paid": "ntRefund",
  "moveout-reminder": "ntMoveOut",
  "agreement-changed": "ntAgreement",
  "repair-updates": "ntRepair",
  announcement: "ntAnnounce",
  "staff-alerts": "ntTeamAlert",
  tip: "ntTip",
  referral: "ntReferral",
  "billing-due": "ntBillDue",
  "bill-reminder": "ntBillRem",
};
export const flowTitle = (flow: string, lang: Lang): string => makeT(lang)(TITLE[flow] ?? "ntTeamAlert");

type Sub = { id: string; endpoint: string; p256dh: string; auth: string };
type Payload = { title: string; body: string; url?: string; tag?: string };

/** Send one payload to some phones. Phones that have gone (the person cleared the browser, or removed the app) are forgotten. */
export async function pushTo(subs: Sub[], payload: Payload): Promise<{ tried: number; ok: number }> {
  if (!subs.length || !(await setup())) return { tried: 0, ok: 0 };
  const data = JSON.stringify({ ...payload, body: payload.body.slice(0, 400) });
  const results = await Promise.allSettled(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, data, { TTL: 24 * 3600, timeout: 8000 });
        await db.pushSubscription.update({ where: { id: s.id }, data: { lastOkAt: new Date(), failCount: 0 } }).catch(() => undefined);
        return true;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.pushSubscription.deleteMany({ where: { id: s.id } }).catch(() => undefined);
        else {
          const row = await db.pushSubscription.update({ where: { id: s.id }, data: { failCount: { increment: 1 } }, select: { failCount: true } }).catch(() => null);
          if (row && row.failCount >= 10) await db.pushSubscription.deleteMany({ where: { id: s.id } }).catch(() => undefined);
        }
        return false;
      }
    }),
  );
  return { tried: subs.length, ok: results.filter((r) => r.status === "fulfilled" && r.value).length };
}

/** The tenant's My PG link (optionally opening one tile), where a tapped alert takes them. */
export async function tenantUrl(ownerId: string, tenantId: string, tile?: string): Promise<string | undefined> {
  try {
    const token = (await payTokens(ownerId, [tenantId])).get(tenantId);
    if (!token) return undefined;
    return `${await appOrigin()}/pay/${token}${tile ? `#${tile}` : ""}`;
  } catch {
    return undefined;
  }
}

/**
 * Tell a tenant something: kept as a message in My PG, and pushed to every phone of theirs that has alerts on. `body` is the text in the tenant's
 * language, and emailed to tenants who gave an email address. Nothing goes on WhatsApp to tenants. Returns how many phones got it, and whether the email went.
 */
export async function notifyTenant(o: { ownerId: string; tenantId: string; flow: string; body: string; url?: string; lang?: Lang; facts?: EmailFact[]; emailLead?: string; attachments?: { filename: string; content: Buffer }[] }): Promise<{ pushed: number; mailed: boolean }> {
  try {
    const tn = await db.tenant.findFirst({ where: { id: o.tenantId, ownerId: o.ownerId }, select: { language: true, email: true, owner: { select: { language: true, name: true, businessName: true } } } });
    if (!tn) return { pushed: 0, mailed: false };
    const lang = o.lang ?? asLang(tn.language ?? tn.owner.language);
    const title = flowTitle(o.flow, lang);
    const url = withTile(o.flow, o.url ?? (await tenantUrl(o.ownerId, o.tenantId)));
    const note = await db.notification.create({ data: { ownerId: o.ownerId, tenantId: o.tenantId, flow: o.flow, title, body: o.body.slice(0, 600), url: url ?? null } });
    const subs = await db.pushSubscription.findMany({ where: { tenantId: o.tenantId, audience: "TENANT" }, select: { id: true, endpoint: true, p256dh: true, auth: true } });
    const r = await pushTo(subs, { title, body: o.body, url, tag: o.flow });
    // The same message by email, for tenants who gave an email address.
    let emailOk = false;
    if (tn.email && emailEnabled()) {
      const t = makeT(lang);
      const pg = tn.owner.businessName ?? tn.owner.name;
      // Everything they need is in the email (the message and the facts); My PG is a button for anyone who wants more.
      const mail = renderEmail({ pg, lead: o.emailLead ?? o.body, facts: o.facts, url, buttonLabel: t("ntEmailBtn"), openLine: url ? t("ntEmailOpen", { url }) : undefined, footer: t("ntEmailFoot", { pg }) });
      emailOk = await sendEmail({ to: tn.email, subject: `${title} · ${pg}`, text: mail.text, html: mail.html, attachments: o.attachments });
    }
    if (r.tried || emailOk) await db.notification.update({ where: { id: note.id }, data: { pushTried: r.tried, pushOk: r.ok, emailOk } }).catch(() => undefined);
    return { pushed: r.ok, mailed: emailOk };
  } catch (e) {
    console.error("Notify tenant failed:", (e as Error).message);
    return { pushed: 0, mailed: false };
  }
}

/**
 * Tell the team (the owner and everyone on the staff list who turned alerts on) that something needs them, each in their own language.
 * `text` builds the message for a language, like the WhatsApp alert does.
 */
export async function notifyTeam(o: { ownerId: string; flow: string; text: (t: TFn, origin: string) => string; path?: string; /** Only the owner and the managers, not the caretakers or the accountant (PG tips). */ ownerAndManagers?: boolean; /** Also email the owner (default yes). */ email?: boolean; /** Only the owner's own phones, nobody on the staff list (what the owner pays Neravu). */ ownerOnly?: boolean; /** The owner, and staff who hold one of these roles (bills: manager, accountant, co-owner). */ onlyRoles?: string[] }): Promise<{ pushed: number }> {
  try {
    const [owner, staff, origin] = await Promise.all([
      db.owner.findUnique({ where: { id: o.ownerId }, select: { language: true, email: true } }),
      db.staff.findMany({ where: { ownerId: o.ownerId, active: true }, select: { id: true, language: true, roles: true } }),
      appOrigin().catch(() => process.env.APP_URL ?? ""),
    ]);
    // An email to the owner too (the team list has no email addresses yet). At most one per kind of alert every 15 minutes, so a busy day is not a flood.
    if (o.email !== false && owner?.email && emailEnabled() && !tooManyKey(`team-mail:${o.ownerId}:${o.flow}`, 1, 15 * 60 * 1000)) {
      const ot = makeT(asLang(owner.language));
      const link = o.path && origin ? `\n\n${origin}${o.path}` : "";
      await sendEmail({ to: owner.email, subject: flowTitle(o.flow, asLang(owner.language)), text: o.text(ot, origin) + link });
    }
    if (!(await pushConfigured())) return { pushed: 0 };
    const subs = await db.pushSubscription.findMany({ where: { ownerId: o.ownerId, audience: "TEAM" }, select: { id: true, endpoint: true, p256dh: true, auth: true, staffId: true } });
    if (!subs.length) return { pushed: 0 };
    const langOf = new Map(staff.map((s) => [s.id, asLang(s.language ?? owner?.language)]));
    const active = new Set(staff.filter((s) => !o.ownerOnly && (!o.onlyRoles || s.roles.split(",").some((r) => o.onlyRoles!.includes(r.trim()))) && (!o.ownerAndManagers || s.roles.split(",").map((r) => r.trim()).includes("MANAGER"))).map((s) => s.id));
    let pushed = 0;
    const groups = new Map<Lang, Sub[]>();
    for (const s of subs) {
      if (s.staffId && !active.has(s.staffId)) continue; // someone no longer on the team
      const lang = s.staffId ? (langOf.get(s.staffId) ?? asLang(owner?.language)) : asLang(owner?.language);
      groups.set(lang, [...(groups.get(lang) ?? []), s]);
    }
    for (const [lang, list] of groups) {
      const r = await pushTo(list, { title: flowTitle(o.flow, lang), body: o.text(makeT(lang), origin), url: o.path ? `${origin}${o.path}` : origin || undefined, tag: o.flow });
      pushed += r.ok;
    }
    return { pushed };
  } catch (e) {
    console.error("Notify team failed:", (e as Error).message);
    return { pushed: 0 };
  }
}
