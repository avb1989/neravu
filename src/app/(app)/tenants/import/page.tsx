import Link from "next/link";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Onboard current tenants" };

/** The ways to bring in the people who already live here: they fill it themselves, the manager checks what they sent, or the manager types or pastes a list. */
export default async function OnboardHubPage() {
  const owner = await requireCap("tenants.manage");
  const { t } = await getT();
  const waiting = await db.joinRequest.count({ where: { ownerId: owner.id, status: "PENDING", existing: true } });
  const options = [
    { href: "/tenants/new?link=1&tab=stay", title: t("obOptSelf"), body: t("obOptSelfBody"), icon: "📲", id: "self" },
    { href: "/tenants/onboard", title: t("obOptCheck"), body: t("obOptCheckBody"), icon: "✅", id: "check", badge: waiting > 0 ? t("obOptWaiting", { n: waiting }) : null },
    { href: "/tenants/import/list", title: t("obOptList"), body: t("obOptListBody"), icon: "📝", id: "list" },
  ];
  return (
    <>
      <PageHeader back={{ href: "/tenants", label: t("tenantsTitle") }} title={t("impBtn")} subtitle={t("obHubSub")} />
      <div className="space-y-3" data-testid="onboard-options">
        {options.map((o) => (
          <Link key={o.id} href={o.href} data-testid={`option-${o.id}`} className="card flex items-start gap-4 p-4 hover:bg-canvas">
            <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#eaf3f0] text-2xl">{o.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-brand-900">{o.title}</span>
                {o.badge && <span className="rounded-full bg-marigold-100 px-2.5 py-0.5 text-xs font-bold text-marigold-700" data-testid="option-badge">{o.badge}</span>}
              </span>
              <span className="mt-1 block text-sm text-muted">{o.body}</span>
            </span>
            <span aria-hidden className="self-center text-muted">→</span>
          </Link>
        ))}
      </div>
    </>
  );
}
