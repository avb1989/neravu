import Link from "next/link";
import { cookies } from "next/headers";
import { moreTiles } from "@/lib/nav-items";
import { requireActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { Icon } from "@/components/nav";
import { LanguageSwitcher } from "@/components/language-switcher";
import { TextSizeToggle } from "@/components/text-size-toggle";
import { logout } from "@/app/actions/auth";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "More" };

export default async function MorePage() {
  const { t } = await getT();
  const { role, roles } = await requireActor();
  const large = (await cookies()).get("neravu_text")?.value === "lg";
  // Not repeated here: what is already on the bottom bar, and screens that open from a button on another screen.
  const items = moreTiles({ owner: role === "OWNER", roles });
  // Same screens as before, only sorted under three plain headings. Anything not named goes in the last one.
  const daily = ["/dashboard", "/tenants", "/payments", "/complaints", "/maintenance", "/reminders", "/leads"];
  const money = ["/tips", "/expenses", "/cashbook", "/electricity", "/reports", "/export"];
  const groups = [
    { key: "moreGroupDaily" as const, items: items.filter((n) => daily.includes(n.href)) },
    { key: "moreGroupMoney" as const, items: items.filter((n) => money.includes(n.href)) },
    { key: "moreGroupPg" as const, items: items.filter((n) => !daily.includes(n.href) && !money.includes(n.href)) },
  ].filter((g) => g.items.length > 0);
  return (
    <>
      <PageHeader title={t("moreTitle")} subtitle={t("moreSubtitle")} />
      {groups.map((g) => (
        <section key={g.key} className="mb-5">
          <h2 className="mb-2 text-sm font-semibold text-muted">{t(g.key)}</h2>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {g.items.map((n) => (
          <Link key={n.href} href={n.href} className="card flex flex-col items-center gap-1.5 px-1 py-4 text-center text-sm sm:py-6 sm:text-base font-semibold hover:shadow-sm">
            <span className="inline-flex items-center justify-center rounded-2xl bg-brand-50 p-2.5 text-brand-600 shadow-[inset_0_0_0_1px_rgba(15,74,64,0.14)]">
              <Icon name={n.icon} className="h-8 w-8 sm:h-10 sm:w-10" />
            </span>
            {t(n.key)}
          </Link>
        ))}
          </div>
        </section>
      ))}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <LanguageSwitcher />
        <TextSizeToggle large={large} />
      </div>
      <form action={logout} className="mt-6">
        <button className="btn-secondary">{t("logout")}</button>
      </form>
    </>
  );
}
