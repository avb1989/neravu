import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { asLang } from "@/lib/i18n";
import { makeT } from "@/lib/i18n";
import { agreementPending } from "@/lib/notice";
import { fmtDate } from "@/lib/format";
import { AgreementDoc } from "@/components/agreement-doc";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { acceptAgreement } from "@/app/actions/mypg";

export const metadata = { title: "Rent agreement", robots: { index: false } };

/** The tenant reads their rent agreement, as it stands now, from their My PG link. When it changed, they accept it here. */
export default async function MyAgreementPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const tn = await db.tenant.findUnique({
    where: { payToken: token },
    select: {
      name: true, phone: true, idType: true, idNumber: true, moveInDate: true, monthlyRent: true, rentDueDay: true, deposit: true, status: true,
      language: true, agreementDays: true, agreementAcceptedAt: true,
      property: { select: { name: true, address: true, city: true } },
      bed: { select: { label: true, room: { select: { number: true } } } },
      owner: { select: { name: true, businessName: true, language: true, noticeDays: true } },
    },
  });
  if (!tn || tn.status === "MOVED_OUT") notFound();
  const lang = asLang(tn.language ?? tn.owner.language);
  const t = makeT(lang);
  const pending = agreementPending(tn.agreementDays, tn.owner.noticeDays);
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <div className="no-print flex items-center justify-between gap-2">
        <Link href={`/pay/${token}`} className="text-sm text-brand-600 hover:underline">← {t("agrBack")}</Link>
        <PrintButton />
      </div>
      <AgreementDoc lang={lang} ownerName={tn.owner.name} business={tn.owner.businessName ?? tn.property.name} noticeDays={tn.owner.noticeDays} tenant={tn} />
      <div className="no-print">
        {pending ? (
          <ActionForm action={acceptAgreement.bind(null, token)} submitLabel={t("agrAccept")} submitClassName="btn-primary w-full justify-center" />
        ) : tn.agreementAcceptedAt ? (
          <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-700" data-testid="agreement-done">
            {t("agrStatusAccepted", { date: fmtDate(tn.agreementAcceptedAt, lang) })}
          </p>
        ) : null}
      </div>
    </main>
  );
}
