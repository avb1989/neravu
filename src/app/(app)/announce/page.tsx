import Link from "next/link";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { AnnounceComposer } from "@/components/announce-composer";
import { PageHeader } from "@/components/ui";
import { whatsappConfigured } from "@/lib/whatsapp";
import { emailEnabled } from "@/lib/email";
import { pushConfigured } from "@/lib/notify";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Announcements" };
export const maxDuration = 60;

export default async function AnnouncePage() {
  const owner = await requireCap("messaging.manage");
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
      <PageHeader title={t("mtWaTitle")} subtitle={t("annPageSub")} actions={<><Link href="/auto-reminders" className="btn-secondary">{t("annRemindersLink")}</Link><Link href="/reminders" className="btn-secondary">{t("annDuesLink")}</Link></>} />
      <AnnounceComposer properties={properties} tenants={tenants} pgName={owner.businessName ?? properties[0]?.name ?? owner.name} connected={whatsappConfigured() || emailEnabled() || (await pushConfigured())} whatsapp={whatsappConfigured()} />
    </>
  );
}
