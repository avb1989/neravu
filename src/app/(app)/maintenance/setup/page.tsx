import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { SetupPicker } from "@/components/setup-picker";

export const metadata = { title: "Maintenance" };

/** Owner: "What does your PG have?", the quick way to set up Maintenance. */
export default async function SetupPage() {
  const owner = await requireCap("rooms.manage");
  const { t } = await getT();
  const [things, lists, properties] = await Promise.all([
    db.recurringJob.findMany({ where: { ownerId: owner.id, active: true }, select: { kind: true } }),
    db.checklist.findMany({ where: { ownerId: owner.id, active: true }, select: { title: true } }),
    db.property.findMany({ where: { ownerId: owner.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title={t("mtSetupTitle")} subtitle={t("mtSetupSub")} />
      <SetupPicker haveKinds={things.map((x) => x.kind).filter((k): k is string => !!k)} haveLists={lists.map((l) => l.title)} properties={properties} />
    </>
  );
}
