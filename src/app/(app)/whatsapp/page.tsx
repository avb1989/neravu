import { requireCap } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { whatsappConfigured } from "@/lib/whatsapp";
import { Badge, PageHeader } from "@/components/ui";
import { WaFlowsView } from "@/components/wa-flows-view";

export const metadata = { title: "WhatsApp" };

/** Every WhatsApp message Neravu sends or answers. The list lives in src/lib/wa-flows.ts and is kept in step with the code by a test. */
export default async function WhatsAppPage() {
  await requireCap("messaging.manage");
  const { t } = await getT();
  return (
    <>
      <PageHeader title={t("waFlowsTitle")} subtitle={t("waFlowsSub")} actions={whatsappConfigured() ? undefined : <Badge tone="amber">{t("waOff")}</Badge>} />
      <WaFlowsView t={t} />
    </>
  );
}
