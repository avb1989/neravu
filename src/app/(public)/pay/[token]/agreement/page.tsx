import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { asLang } from "@/lib/i18n";
import { makeT } from "@/lib/i18n";
import { AgreementDoc } from "@/components/agreement-doc";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Rent agreement", robots: { index: false } };

/** The tenant reads their rent agreement, as it stands now, from their My PG link. When it changed, they accept it here. */
export default async function MyAgreementPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();
  const tn = await db.tenant.findUnique({
    where: { payToken: token },
    select: {
      name: true, phone: true, idType: true, idNumber: true, moveInDate: true, monthlyRent: true, rentDueDay: true, deposit: true, status: true,
      language: true,
      property: { select: { name: true, address: true, city: true } },
      bed: { select: { label: true, room: { select: { number: true } } } },
      owner: { select: { name: true, businessName: true, language: true, noticeDays: true } },
    },
  });
  if (tn && tn.status === "MOVED_OUT") notFound();
  const jr = tn
    ? null
    : await db.joinRequest.findUnique({
        where: { payToken: token },
        select: { name: true, phone: true, idType: true, idNumber: true, moveInDate: true, claimedRent: true, claimedDeposit: true, language: true, property: { select: { name: true, address: true, city: true } }, bedId: true, owner: { select: { name: true, businessName: true, language: true, noticeDays: true } } },
      });
  if (!tn && !jr) notFound();
  const jbed = jr?.bedId ? await db.bed.findUnique({ where: { id: jr.bedId }, select: { label: true, room: { select: { number: true } } } }) : null;
  const doc = tn ?? { name: jr!.name, phone: jr!.phone, idType: jr!.idType, idNumber: jr!.idNumber, moveInDate: jr!.moveInDate ?? new Date(), monthlyRent: jr!.claimedRent ?? 0, rentDueDay: Math.min((jr!.moveInDate ?? new Date()).getUTCDate(), 28), deposit: jr!.claimedDeposit ?? 0, property: jr!.property, bed: jbed, language: jr!.language, owner: jr!.owner };
  const lang = asLang(doc.language ?? doc.owner.language);
  const t = makeT(lang);
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <div className="no-print flex items-center justify-between gap-2">
        <Link href={`/pay/${token}#agreement`} className="text-sm text-brand-600 hover:underline">← {t("agrBack")}</Link>
        <PrintButton />
      </div>
      <AgreementDoc lang={lang} ownerName={doc.owner.name} business={doc.owner.businessName ?? doc.property.name} noticeDays={doc.owner.noticeDays} tenant={doc} />
    </main>
  );
}
