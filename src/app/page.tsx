import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { LanguageSwitcher } from "@/components/language-switcher";
import { currentActor } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import type { MsgKey } from "@/lib/i18n";
import { Glyph, WhatsAppIcon } from "@/components/icons";

// The one-page "what Neravu does", in the visitor's language. Also what you show an owner on your phone.
// One portal that keeps the tenant, the staff and the owner in step: three cards, each with what that person does.
const ROLES: { icon: string; name: MsgKey; sub: MsgKey; points: MsgKey[]; tone: string }[] = [
  { icon: "home", name: "lpRoleT", sub: "lpRoleTs", points: ["lpRt1", "lpRt2", "lpRt3"], tone: "bg-marigold-500" },
  { icon: "staff", name: "lpRoleS", sub: "lpRoleSs", points: ["lpRs1", "lpRs2", "lpRs3"], tone: "bg-brand-600" },
  { icon: "user", name: "lpRoleO", sub: "lpRoleOs", points: ["lpRo1", "lpRo2", "lpRo3"], tone: "bg-emerald-700" },
];

const WORRIES: MsgKey[] = ["lpW1", "lpW2", "lpW3", "lpW4", "lpW5", "lpW6", "lpW7", "lpW8", "lpW9", "lpW10", "lpW11", "lpW12"];
const VS: [MsgKey, MsgKey][] = [
  ["lpVn1", "lpVy1"],
  ["lpVn2", "lpVy2"],
  ["lpVn3", "lpVy3"],
  ["lpVn4", "lpVy4"],
  ["lpVn5", "lpVy5"],
  ["lpVn6", "lpVy6"],
  ["lpVn7", "lpVy7"],
];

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
        <section className="mx-auto max-w-6xl px-4 pt-4 pb-10 sm:px-5 md:pt-14 md:pb-14">
          <p className="mb-3 inline-block rounded-full bg-marigold-100 px-3 py-1 text-sm font-semibold text-marigold-700">{t("lpTag")}</p>
          <h1 className="max-w-4xl text-4xl leading-tight font-extrabold tracking-tight text-brand-900 md:text-6xl">{t("lpTitle")}</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">{t("lpSub")}</p>
          <div className="mt-6 grid max-w-xl grid-cols-2 gap-3" data-testid="lp-offer">
            <div className="flex flex-col justify-center rounded-2xl bg-marigold-400 px-3 py-4 text-center text-brand-900 shadow-[0_5px_0_var(--color-marigold-700)]">
              <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpGuar")}</p>
              <p className="text-xl leading-tight font-extrabold sm:text-2xl">{t("lpGuarB")}</p>
            </div>
            <div className="flex flex-col justify-center rounded-2xl border-2 border-brand-900 bg-white px-3 py-4 text-center text-brand-900">
              <p className="text-xs font-extrabold tracking-widest uppercase">{t("lpUpTo")}</p>
              <p className="text-xl leading-tight font-extrabold sm:text-2xl">{t("lpUpToB")}</p>
            </div>
          </div>
          <p className="mt-3 text-base font-semibold text-brand-900">{t("lpFlat")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/signup" className="btn-primary px-6 py-3 text-base" data-testid="lp-start">
              {t("lpStart")}
            </Link>
            {waButton}
          </div>
        </section>

        <section className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
            <h2 className="mb-5 text-xl font-bold text-brand-900 md:text-2xl">{t("lpWhat")}</h2>
            <div className="grid gap-4 md:grid-cols-3" data-testid="lp-roles">
              {ROLES.map((r) => (
                <div key={r.name} className="overflow-hidden rounded-2xl border border-line">
                  <div className={`flex items-center gap-3 px-4 py-3 text-white ${r.tone}`}>
                    <Glyph g={r.icon} className="h-8 w-8" />
                    <div>
                      <h3 className="text-lg leading-tight font-extrabold">{t(r.name)}</h3>
                      <p className="text-sm opacity-90">{t(r.sub)}</p>
                    </div>
                  </div>
                  <ul className="space-y-2 p-4">
                    {r.points.map((k) => (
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
            <p className="mt-4 rounded-xl bg-marigold-100 px-4 py-3 text-center text-base font-bold text-marigold-700">{t("lpAuto")}</p>
          </div>
        </section>

        <section className="border-t border-line bg-brand-900 text-white">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-5 md:py-12">
            <h2 className="mb-4 text-xl font-bold md:text-2xl">{t("lpWorryTitle")}</h2>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="lp-worries">
              {WORRIES.map((k) => (
                <li key={k} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 text-base font-semibold">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-marigold-400 text-sm font-extrabold text-brand-900">
                    ✓
                  </span>
                  {t(k)}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
          <h2 className="mb-5 text-xl font-bold text-brand-900 md:text-2xl">{t("lpVsTitle")}</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 md:gap-x-4" data-testid="lp-vs">
            <p className="rounded-t-xl bg-red-700 px-3 py-2 text-base font-extrabold text-white md:text-lg">{t("lpVsNow")}</p>
            <p className="rounded-t-xl bg-brand-900 px-3 py-2 text-base font-extrabold text-marigold-400 md:text-lg">{t("lpVsNew")}</p>
            {VS.map(([n, y]) => (
              <div key={n} className="contents">
                <p className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-3 text-sm font-semibold text-red-900 md:text-base">
                  <span aria-hidden className="mt-0.5 font-extrabold text-red-700">✕</span>
                  {t(n)}
                </p>
                <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-3 text-sm font-semibold text-emerald-900 md:text-base">
                  <span aria-hidden className="mt-0.5 font-extrabold text-emerald-700">✓</span>
                  {t(y)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-5 md:py-14">
          <h2 className="text-xl font-bold text-brand-900 md:text-2xl">{t("lpHow")}</h2>
          <p className="mt-1 mb-5 text-base text-muted">{t("lpHowSub")}</p>
          <ol className="grid gap-3 md:grid-cols-3">
            {(["lpS1", "lpS2", "lpS3"] as MsgKey[]).map((k, i) => (
              <li key={k} className="card flex items-start gap-3 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marigold-100 text-base font-bold text-marigold-700">{i + 1}</span>
                <span className="text-base">{t(k)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-brand-900 text-white">
          <div className="mx-auto max-w-6xl px-4 py-10 text-center sm:px-5 md:py-14">
            <h2 className="text-2xl font-extrabold md:text-4xl">{t("lpCtaTitle")}</h2>
            <p className="mt-2 text-base text-white/80 md:text-lg">{t("lpCtaSub")}</p>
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
