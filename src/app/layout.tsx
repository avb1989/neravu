import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { getLang } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import { Suspense } from "react";
import { RequiredMarker } from "@/components/required-marker";
import { TapFeedback } from "@/components/tap-feedback";
import { catalogVersion } from "@/lib/i18n/dict";
import "@/lib/i18n/register";
// Neravu's one typeface: used for the wordmark and for all text. Self-hosted (about 28 KB for the Latin letters, loaded only when used).
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Neravu · PG management", template: "%s · Neravu" },
  description: "Run your PG from your phone: rent, repairs, staff, bills, beds and tenants, every job looked after. First 3 months free, flat pricing, no per-bed charges.",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Neravu", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#0f4a40", viewportFit: "cover" };

const OLD_BROWSER_CHECK = `(function(){try{var ok=window.CSS&&CSS.supports&&CSS.supports("color","color-mix(in srgb, red, blue)")&&CSS.supports("selector(:has(*))");if(ok)return;var d=document.createElement("div");d.setAttribute("data-testid","old-browser");d.setAttribute("style","position:fixed;left:0;right:0;top:0;z-index:99999;background:#8a1c1c;color:#fff;padding:10px 14px;font:14px/1.4 sans-serif");d.textContent="This page needs a newer browser to look right. Please update Chrome in the Play Store, or open this link in Chrome. | ऐसे पेज के लिए नया browser चाहिए: Play Store में Chrome update करें। | ಹೊಸ browser ಬೇಕು: Play Store ನಲ್ಲಿ Chrome update ಮಾಡಿ. | కొత్త browser కావాలి: Play Store లో Chrome update చేయండి.";document.documentElement.appendChild(d)}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const large = (await cookies()).get("neravu_text")?.value === "lg";
  return (
    <html lang={lang === "en" ? "en-IN" : lang} data-text={large ? "lg" : undefined}>
      <body>
        <I18nProvider lang={lang} version={catalogVersion(lang)}>{children}</I18nProvider>
        <RequiredMarker />
        <Suspense fallback={null}><TapFeedback /></Suspense>
        {/* Neravu's styling needs a browser from 2023 or newer (Chrome 111). On an older one the page can look broken, so say why and what to do. */}
        <script dangerouslySetInnerHTML={{ __html: OLD_BROWSER_CHECK }} />
      </body>
    </html>
  );
}
