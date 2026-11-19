import "server-only";
import { db } from "./db";
import { asLang, makeT } from "./i18n";
import { phoneKey } from "./join";
import { payTokens } from "./paylink";
import { appOrigin } from "./url";
import { sendText as sendRaw } from "./whatsapp";
import { step } from "./wa-sender";
import type { Inbound } from "./wa-inbound";
import { inFlow } from "./wa-flow-context";

/**
 * Tenants pay, and prove that they paid, only in My PG. Nothing is recorded from WhatsApp. A tenant who writes to the
 * PG's number (a screenshot, "I paid", anything) is told once a day where to do it: their My PG link, and the manager's number.
 */

type Candidate = Awaited<ReturnType<typeof candidatesFor>>[number];

async function candidatesFor(key: string) {
  const rows = await db.tenant.findMany({
    where: { status: { in: ["ACTIVE", "NOTICE"] }, phone: { contains: key.slice(-6) } },
    select: { id: true, name: true, phone: true, language: true, ownerId: true, owner: { select: { name: true, businessName: true, language: true, phone: true } } },
  });
  return rows.filter((t) => phoneKey(t.phone) === key);
}

/** Tenants staying who use this WhatsApp number (usually one). */
export async function tenantsByPhone(from: string): Promise<Candidate[]> {
  const key = phoneKey(from);
  return key.length >= 10 ? candidatesFor(key) : [];
}

/** Returns true when the message was dealt with. */
export async function handleTenantInbound(m: Inbound, tenants: Candidate[]): Promise<boolean> {
  return inFlow("reply-tenant", async () => {
    const tenant = tenants[0];
    if (!tenant) return false;
    await step(m.id, "tenant message: pointed to My PG (payments are not taken on WhatsApp)");
    // Once a day is enough: a tenant who sends several pictures is not answered several times.
    try {
      await db.careNotice.create({ data: { key: `wa-mypg:${tenant.id}:${new Date().toISOString().slice(0, 10)}` } });
    } catch {
      return true;
    }
    const t = makeT(asLang(tenant.language ?? tenant.owner.language));
    const token = (await payTokens(tenant.ownerId, [tenant.id])).get(tenant.id);
    const url = token ? `${await appOrigin().catch(() => process.env.APP_URL ?? "")}/pay/${token}` : "-";
    const pg = tenant.owner.businessName ?? tenant.owner.name;
    const r = await sendRaw(m.from, t("wtUsePg", { name: tenant.name.split(" ")[0], pg, url, phone: tenant.owner.phone ?? "-" }));
    if (!r.ok) console.error(`Reply to ...${m.from.slice(-4)} was not delivered: ${r.detail}`);
    return true;
  });
}
