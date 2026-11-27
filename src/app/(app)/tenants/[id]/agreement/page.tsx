import { BackLink } from "@/components/back-link";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCap } from "@/lib/auth";
import { LANGS, asLang, isLang } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { AgreementDoc } from "@/components/agreement-doc";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Rent agreement" };

export default async function AgreementPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const owner = await requireCap("tenants.manage");
  const { t: ui, lang: uiLang } = await getT();
  const t0 = await db.tenant.findFirst({
    where: { id, ownerId: owner.id },
    include: { property: true, bed: { include: { room: true } } },
  });
  if (!t0) notFound();
  const t = t0;
  // Printed in the tenant's own language unless the owner picks another one.
  const lang = isLang(sp.lang) ? sp.lang : asLang(t.language ?? uiLang);
  const business = owner.businessName ?? t.property.name;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <BackLink fallback={`/tenants/${t.id}`} className="text-sm text-brand-600 hover:underline" />
        <div className="flex items-center gap-2">
          {LANGS.map((l) => (
            <Link
              key={l.code}
              href={`/tenants/${t.id}/agreement?lang=${l.code}`}
              className={`rounded-lg px-2.5 py-1 text-sm font-medium ring-1 ring-line ${lang === l.code ? "bg-brand-600 text-white" : "bg-white text-muted"}`}
            >
              {l.label}
            </Link>
          ))}
          <PrintButton />
        </div>
      </div>
      <AgreementDoc lang={lang} ownerName={owner.name} business={business} noticeDays={owner.noticeDays} tenant={t} disclaimer />
    </div>
  );
}
