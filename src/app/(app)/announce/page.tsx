import { db } from "@/lib/db";
import { requireActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { AnnounceComposer } from "@/components/announce-composer";
import { PageHeader } from "@/components/ui";
import { whatsappConfigured } from "@/lib/whatsapp";

export const metadata = { title: "Message everyone" };

export default async function AnnouncePage() {
  const { owner, role } = await requireActor();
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
      <PageHeader title="WhatsApp messages" subtitle="Send announcements to tenants directly from Neravu. No need to open WhatsApp." />
      <AnnounceComposer properties={properties} tenants={tenants} pgName={owner.businessName ?? properties[0]?.name ?? owner.name} connected={whatsappConfigured()} />
    </>
  );
}
