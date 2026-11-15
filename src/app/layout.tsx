import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { getLang } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Neravu · PG management", template: "%s · Neravu" },
  description: "Run your PG without the spreadsheets: beds, tenants, rent and dues in one place.",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Neravu", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#1f4a82", viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const large = (await cookies()).get("neravu_text")?.value === "lg";
  return (
    <html lang={lang === "en" ? "en-IN" : lang} data-text={large ? "lg" : undefined}>
      <body>
        <I18nProvider lang={lang}>{children}</I18nProvider>
      </body>
    </html>
  );
}
