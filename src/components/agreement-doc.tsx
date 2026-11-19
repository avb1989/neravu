import { fmtDate, rupees } from "@/lib/format";
import { today } from "@/lib/dates";
import { makeT, type Lang } from "@/lib/i18n";

type Props = {
  lang: Lang;
  ownerName: string;
  business: string;
  noticeDays: number;
  tenant: {
    name: string;
    phone: string;
    idType: string | null;
    idNumber: string | null;
    moveInDate: Date;
    monthlyRent: number;
    rentDueDay: number;
    deposit: number;
    property: { name: string; address: string | null; city: string | null };
    bed: { label: string; room: { number: string } } | null;
  };
  /** Show the "sample, get it checked" note (the owner's printout). */
  disclaimer?: boolean;
};

/** The rent agreement text, in one language, as the owner prints it and as the tenant reads it in My PG. */
export function AgreementDoc({ lang, ownerName, business, noticeDays, tenant: t, disclaimer = false }: Props) {
  const a = makeT(lang);
  const place = [t.property.name, t.property.address, t.property.city].filter(Boolean).join(", ");
  const bed = t.bed ? a("agrRoomBed", { r: t.bed.room.number, b: t.bed.label }) : a("agrABed");
  const idLine = t.idType && t.idNumber ? `${t.idType} ${t.idNumber}` : a("agrIdOnRecord");
  return (
    <article lang={lang} className="card space-y-4 p-6 text-sm leading-relaxed sm:p-8" data-testid="agreement-doc">
      <h1 className="text-center text-lg font-bold tracking-wide text-brand-900 uppercase">{a("agrTitle")}</h1>
      <p>{a("agrIntro", { date: fmtDate(today(), lang), owner: ownerName, pg: business, tenant: t.name, id: idLine, phone: t.phone })}</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>{a("agr1", { bed, place, date: fmtDate(t.moveInDate, lang) })}</li>
        <li>{a("agr2", { rent: rupees(t.monthlyRent), day: t.rentDueDay })}</li>
        <li>{a("agr3", { deposit: rupees(t.deposit) })}</li>
        <li>{a("agr4")}</li>
        <li data-testid="agreement-notice">{a("agr5", { days: noticeDays })}</li>
        <li>{a("agr6")}</li>
      </ol>
      <div className="grid grid-cols-2 gap-10 pt-14">
        <p className="border-t border-ink/60 pt-1">{a("agrOwner", { name: ownerName })}</p>
        <p className="border-t border-ink/60 pt-1">{a("agrOccupant", { name: t.name })}</p>
      </div>
      {disclaimer && <p className="no-print text-xs text-muted">{a("agrDisclaimer")}</p>}
    </article>
  );
}

/**
 * The agreement as someone signing up through the Join form reads it: the room, rent and deposit are not known yet, so
 * those clauses say "as agreed", and the notice period and the house rules are the owner's.
 */
export function AgreementTerms({ lang, ownerName, business, place, noticeDays, houseRules }: { lang: Lang; ownerName: string; business: string; place: string; noticeDays: number; houseRules: string | null }) {
  const a = makeT(lang);
  return (
    <article lang={lang} className="space-y-4 text-sm leading-relaxed" data-testid="agreement-terms">
      <h1 className="text-center text-base font-bold tracking-wide text-brand-900 uppercase">{a("agrTitle")}</h1>
      <p>{a("agrIntro", { date: fmtDate(today(), lang), owner: ownerName, pg: business, tenant: "________", id: "________", phone: "________" })}</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>{a("agrJoin1", { place })}</li>
        <li>{a("agrJoin2")}</li>
        <li>{a("agrJoin3")}</li>
        <li>{a("agr4")}</li>
        <li data-testid="agreement-notice">{a("agr5", { days: noticeDays })}</li>
        <li>{a("agr6")}</li>
      </ol>
      {houseRules && (
        <div>
          <p className="font-semibold text-brand-900">{a("agrJoinRules")}</p>
          <p className="mt-1 whitespace-pre-line">{houseRules}</p>
        </div>
      )}
      <p className="font-medium">{a("agrJoinEnd")}</p>
    </article>
  );
}
