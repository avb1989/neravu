import Link from "next/link";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { AnnounceComposer } from "@/components/announce-composer";
import { PageHeader } from "@/components/ui";
import { whatsappConfigured } from "@/lib/whatsapp";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "WhatsApp messages" };
export const maxDuration = 60;

export default async function AnnouncePage() {
  const owner = await requireOwner();
  const { t } = await getT();
  const [properties, tenants] = await Promise.all([
    db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.tenant.findMany({
      where: { ownerId: owner.id, status: { in: ["ACTIVE", "NOTICE"] } },
      select: { id: true, name: true, phone: true, language: true, propertyId: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return (
    <>
      <PageHeader title={t("mtWaTitle")} subtitle="Send announcements to tenants directly from Neravu. No need to open WhatsApp." actions={<><Link href="/auto-reminders" className="btn-secondary">Rent reminders &amp; history</Link><Link href="/reminders" className="btn-secondary">Dues list</Link></>} />
      <AnnounceComposer properties={properties} tenants={tenants} pgName={owner.businessName ?? properties[0]?.name ?? owner.name} connected={whatsappConfigured()} />
    </>
  );
}
