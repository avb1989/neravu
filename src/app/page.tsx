import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { currentActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { Glyph, WhatsAppIcon } from "@/components/icons";

// The front page. One feeling to leave an owner with, at a glance: every day-to-day job of my PG is covered.
// So it shows the whole day, then every area, then the people. It says what the owner gets and how easy it is, never how it works.

const COVERS: MsgKey[] = ["lpC1", "lpC2", "lpC3", "lpC4", "lpC5", "lpC6", "lpC7", "lpC8", "lpC9", "lpC10", "lpC11", "lpC12"];
const MOCK: MsgKey[] = ["lpM1", "lpM2", "lpM3", "lpM4", "lpM5"];

// A day in the PG: when it happens, and the three things that are taken care of.
const DAY: { when: MsgKey; tone: string; lines: MsgKey[] }[] = [
  { when: "lpD1", tone: "bg-marigold-500", lines: ["lpDm1", "lpDm2", "lpDm3"] },
  { when: "lpD2", tone: "bg-brand-600", lines: ["lpDd1", "lpDd2", "lpDd3"] },
  { when: "lpD3", tone: "bg-brand-900", lines: ["lpDe1", "lpDe2", "lpDe3"] },
  { when: "lpD4", tone: "bg-emerald-700", lines: ["lpDx1", "lpDx2", "lpDx3"] },
];

// Every area of running a PG, with what the owner gets.
const AREAS: [string, MsgKey, MsgKey][] = [
  ["wallet", "lpAr1t", "lpAr1b"],
  ["receipt", "lpAr2t", "lpAr2b"],
  ["userplus", "lpAr3t", "lpAr3b"],
  ["bed", "lpAr4t", "lpAr4b"],
  ["wrench", "lpAr5t", "lpAr5b"],
  ["staff", "lpAr6t", "lpAr6b"],
  ["coin", "lpAr7t", "lpAr7b"],
  ["bolt", "lpAr8t", "lpAr8b"],
  ["phone", "lpAr9t", "lpAr9b"],
  ["megaphone", "lpAr10t", "lpAr10b"],
  ["door", "lpAr11t", "lpAr11b"],
  ["chart", "lpAr12t", "lpAr12b"],
];

const TRIO: { icon: string; name: MsgKey; body: MsgKey; tone: string }[] = [
  { icon: "home", name: "lpTrioT", body: "lpTrioTb", tone: "bg-marigold-500" },
  { icon: "staff", name: "lpTrioS", body: "lpTrioSb", tone: "bg-brand-600" },
  { icon: "user", name: "lpTrioO", body: "lpTrioOb", tone: "bg-emerald-700" },
];

const EASE: MsgKey[] = ["lpE1", "lpE2", "lpE3", "lpE4", "lpE5", "lpE6"];

// Neravu's own WhatsApp number (digits only, with the country code).
const WA_NUMBER = "916363462003";
const WA_SHOWN = "63634 62003";

export default async function Home() {
  if (await currentActor()) redirect("/dashboard");
  const { t } = await getT();
  const wa = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(t("lpWaMsg"))}`;
  const waButton = (
    <a href={wa} target="_blank" rel="noopener noreferrer" className="btn-wa px-6 py-3 text-base" data-testid="lp-wa">
      <WhatsAppIcon />
      {t("lpWa")}
    </a>
  );
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
        <Logo />
        <div className="flex flex-wrap items-center gap-2">
          <LanguageSwitcher />
          <Link href="/login" className="btn-secondary">
            {t("lpLogin")}
          </Link>
        </div>
      </header>
      <main>
        {/* The first screen: one clear promise, the offer, and a glimpse of a day that is under control. */}
        <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 pt-4 pb-10 sm:px-5 md:grid-cols-[1.15fr_1fr] md:pt-12 md:pb-14">
          <div>
            <p className="mb-3 inline-block rounded-full bg-marigold-100 px-3 py-1 text-sm font-semibold text-marigold-700">{t("lpTag")}</p>
            <h1 className="max-w-3xl text-4xl leading-tight font-extrabold tracking-tight text-brand-900 md:text-6xl">{t("lpTitle")}</h1>
            <p className="mt-2 max-w-2xl text-xl font-bold text-brand-600 md:text-3xl">{t("lpTitle2")}</p>
            <p className="mt-4 max-w-xl text-lg text-muted">{t("lpSub")}</p>
            <div className="mt-6 grid max-w-md grid-cols-2 gap-3" data-testid="lp-offer">
              <div className="flex flex-col justify-center rounded-2xl bg-marigold-400 px-3 py-3 text-center text-brand-900 shadow-[0_5px_0_var(--color-marigold-700)]">
                <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpGuar")}</p>
                <p className="text-xl leading-tight font-extrabold">{t("lpGuarB")}</p>
              </div>
              <div className="flex flex-col justify-center rounded-2xl border-2 border-brand-900 bg-white px-3 py-3 text-center text-brand-900">
                <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpUpTo")}</p>
                <p className="text-xl leading-tight font-extrabold">{t("lpUpToB")}</p>
              </div>
            </div>
            <p className="mt-3 text-base font-semibold text-brand-900">{t("lpFlat")}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/signup" className="btn-primary px-6 py-3 text-base" data-testid="lp-start">
                {t("lpStart")}
              </Link>
              {waButton}
            </div>
          </div>

          <div className="rounded-3xl border border-line bg-white p-4 shadow-lg sm:p-5" data-testid="lp-mock">
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-extrabold text-brand-900">{t("lpMockTitle")}</p>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">{t("lpMockEx")}</span>
            </div>
            <ul className="mt-3 space-y-2">
              {MOCK.map((k) => (
                <li key={k} className="flex items-start gap-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-base font-semibold text-emerald-900">
                  <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-extrabold text-white">
                    ✓
                  </span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* The whole list, right under the promise: nothing is left out. */}
        <section className="bg-brand-900 text-white" data-testid="lp-covers">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-5 md:py-8">
            <p className="mb-3 text-sm font-bold tracking-widest text-marigold-400 uppercase">{t("lpCovers")}</p>
            <ul className="flex flex-wrap gap-2">
              {COVERS.map((k) => (
                <li key={k} className="rounded-full bg-white/10 px-4 py-2 text-base font-semibold">
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
          <h2 className="mb-5 text-2xl font-extrabold text-brand-900 md:text-3xl">{t("lpDayTitle")}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="lp-day">
            {DAY.map((d) => (
              <div key={d.when} className="overflow-hidden rounded-2xl border border-line bg-white">
                <p className={`px-4 py-2.5 text-base font-extrabold text-white ${d.tone}`}>{t(d.when)}</p>
                <ul className="space-y-3 p-4">
                  {d.lines.map((k) => (
                    <li key={k} className="flex items-start gap-3 text-base font-semibold text-brand-900">
                      <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-xs font-extrabold text-white">
                        ✓
                      </span>
                      {t(k)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
            <h2 className="mb-5 text-2xl font-extrabold text-brand-900 md:text-3xl">{t("lpAreas")}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="lp-areas">
              {AREAS.map(([icon, title, body]) => (
                <div key={title} className="rounded-2xl border border-line p-4 sm:p-5">
                  <p className="text-brand-700" aria-hidden>
                    <Glyph g={icon} className="h-9 w-9" />
                  </p>
                  <h3 className="mt-2 text-base font-bold text-brand-900">{t(title)}</h3>
                  <p className="mt-1 text-sm text-muted">{t(body)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
          <h2 className="mb-5 text-2xl font-extrabold text-brand-900 md:text-3xl">{t("lpTrioTitle")}</h2>
          <div className="grid gap-4 md:grid-cols-3" data-testid="lp-trio">
            {TRIO.map((r) => (
              <div key={r.name} className="overflow-hidden rounded-2xl border border-line bg-white">
                <div className={`flex items-center gap-3 px-4 py-3 text-white ${r.tone}`}>
                  <Glyph g={r.icon} className="h-8 w-8" />
                  <h3 className="text-lg font-extrabold">{t(r.name)}</h3>
                </div>
                <p className="p-4 text-base font-semibold text-brand-900">{t(r.body)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
            <h2 className="mb-5 text-2xl font-extrabold text-brand-900 md:text-3xl">{t("lpEaseTitle")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="lp-ease">
              {EASE.map((k) => (
                <li key={k} className="flex items-center gap-3 rounded-2xl bg-brand-50 px-4 py-4 text-base font-bold text-brand-900">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marigold-400 text-sm font-extrabold text-brand-900">
                    ✓
                  </span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="bg-brand-900 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 text-center sm:px-5 md:py-14">
            <h2 className="text-2xl font-extrabold md:text-4xl">{t("lpCtaTitle")}</h2>
            <p className="mt-2 text-base text-white/80 md:text-lg">{t("lpCtaSub")}</p>
            <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-3">
              <div className="flex flex-col justify-center rounded-2xl bg-marigold-400 px-3 py-3 text-center text-brand-900">
                <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpGuar")}</p>
                <p className="text-lg leading-tight font-extrabold">{t("lpGuarB")}</p>
              </div>
              <div className="flex flex-col justify-center rounded-2xl bg-white px-3 py-3 text-center text-brand-900">
                <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpUpTo")}</p>
                <p className="text-lg leading-tight font-extrabold">{t("lpUpToB")}</p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/signup" className="btn bg-marigold-400 px-6 py-3 text-base font-bold text-brand-900 hover:bg-marigold-500">
                {t("lpStart")}
              </Link>
              {waButton}
            </div>
            <p className="mt-4 text-sm text-white/70">{t("lpFlat")}</p>
          </div>
        </section>
      </main>
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-muted sm:px-5">
        <span>© {new Date().getFullYear()} Neravu</span>
        <a href={wa} target="_blank" rel="noopener noreferrer" className="underline">
          WhatsApp {WA_SHOWN}
        </a>
        <Link href="/privacy" className="underline">
          {t("lpPrivacy")}
        </Link>
      </footer>
    </div>
  );
}
