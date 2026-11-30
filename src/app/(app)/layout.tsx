import Link from "next/link";
import { cookies } from "next/headers";
import { Logo } from "@/components/logo";
import { SideNav } from "@/components/nav";
import { LanguageButton, LanguageSwitcher } from "@/components/language-switcher";
import { TextSizeToggle } from "@/components/text-size-toggle";
import { requireActor } from "@/lib/auth";
import { moreFor, navFor } from "@/lib/nav-items";
import { Suspense } from "react";
import { AppBar } from "@/components/app-bar";
import { NavTracker } from "@/components/nav-tracker";
import { Toaster } from "@/components/toast";
import { emailEnabled } from "@/lib/email";
import { AlertsAsk } from "@/components/alerts-ask";
import { VerifyBanner } from "@/components/verify-banner";
import { getT } from "@/lib/i18n/server";
import { catalogVersion } from "@/lib/i18n/dict";
import { logout } from "@/app/actions/auth";
import { NotificationTray } from "@/components/notification-tray";
import { vapidPublicKey } from "@/lib/notify";
import { buildNotifications } from "@/lib/notifications";
import { pricePerPg } from "@/lib/neravu-billing";
import { billingState, coveredUntil, daysLeft, GRACE_DAYS } from "@/lib/billing-rules";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { owner, role, roles, staff } = await requireActor();
  const isOwner = role === "OWNER";
  const { t, lang } = await getT();
  const pushKey = await vapidPublicKey();
  const notes = await buildNotifications({ ownerId: owner.id, isOwner, staffId: staff?.id, lang });
  const large = (await cookies()).get("neravu_text")?.value === "lg";
  // The Neravu bill: a banner when the time is nearly up, due, or over (then the PG is view-only).
  const now = new Date();
  const bState = billingState(owner, now, (await pricePerPg()) !== null);
  const bLeft = daysLeft(owner, now);
  const bShow = bState === "DUE" || bState === "LOCKED" || ((bState === "FREE" || bState === "PAID") && bLeft <= 7);
  const bDay = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return (
    <div className="min-h-screen lg:pl-60">
      {/* Start downloading this language's texts together with the page (React moves this into the head), not after the app code has run. */}
      <link rel="preload" href={`/i18n/${lang}?v=${catalogVersion(lang)}`} as="fetch" crossOrigin="anonymous" />
      <aside className="no-print fixed inset-y-0 left-0 hidden w-60 flex-col bg-brand-700 p-4 [--icon-accent:#ffaa33] lg:flex">
        <Link href="/dashboard" className="mb-8 px-2 pt-1">
          <Logo light />
        </Link>
        <SideNav items={navFor({ owner: isOwner, roles })} />
        <div className="mt-auto space-y-3">
          <LanguageSwitcher grid className="w-full" />
          <div className="rounded-xl bg-brand-900/40 p-3">
            <p className="truncate text-sm font-medium text-white">{isOwner ? owner.name : staff?.name}</p>
            <p className="truncate text-xs text-brand-200">{isOwner ? (owner.phone ?? owner.email) : `${t("roleStaff")} · ${owner.businessName ?? owner.name}`}</p>
            <div className="mt-2 flex items-center gap-3">
              {isOwner && (
                <Link href="/settings" className="text-xs font-medium text-brand-100 hover:underline">
                  {t("navSettings")}
                </Link>
              )}
              <Link href="/help" className="text-xs font-medium text-brand-100 hover:underline">
                {t("navHelp")}
              </Link>
              <form action={logout}>
                <button className="text-xs font-medium text-marigold-400 hover:underline">{t("logout")}</button>
              </form>
            </div>
          </div>
        </div>
      </aside>
      <Suspense fallback={null}>
        <NavTracker />
      </Suspense>
      <AppBar
        items={moreFor({ owner: isOwner, roles })}
        right={
          <>
            <NotificationTray notes={notes} pushKey={pushKey} onDark />
            <LanguageButton />
          </>
        }
      />
      <main className="mx-auto max-w-[100rem] px-4 pt-4 pb-24 sm:px-6 sm:pt-6 lg:px-8 lg:pt-10 lg:pb-12">
        <div className="no-print mb-4 hidden items-center justify-end gap-3 lg:flex">
          <NotificationTray notes={notes} pushKey={pushKey} />
          <TextSizeToggle large={large} />
        </div>
        {bShow && (isOwner || bState === "LOCKED") && (
          <div role="alert" data-testid="billing-banner" className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${bState === "LOCKED" ? "border-red-300 bg-red-50 text-red-900" : "border-marigold-400 bg-marigold-100 text-brand-900"}`}>
            <span>
              {bState === "LOCKED" ? t(isOwner ? "billBannerLocked" : "billBannerStaff")
                : bState === "DUE" ? t("billBannerDue", { date: bDay(new Date(coveredUntil(owner).getTime() + GRACE_DAYS * 86_400_000)) })
                : t("billBannerSoon", { n: bLeft })}
            </span>
            {isOwner && (
              <Link href="/billing" className="btn-primary">
                {t("billBannerBtn")}
              </Link>
            )}
          </div>
        )}
        {isOwner && !owner.phoneKey && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-marigold-400 bg-marigold-100 px-4 py-3 text-sm text-brand-900">
            <span>{t("needMobileBanner")}</span>
            <Link href="/settings" className="btn-primary">
              {t("needMobileBtn")}
            </Link>
          </div>
        )}
        <AlertsAsk publicKey={pushKey} audience="team" />
        {isOwner && emailEnabled() && !owner.emailVerifiedAt && <VerifyBanner email={owner.email} />}
        {children}
        <Toaster />
      </main>
    </div>
  );
}
