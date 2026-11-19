import { ActionForm } from "@/components/action-form";
import { WaNote } from "@/components/wa-note";
import { Field } from "@/components/ui";
import { recordPayment } from "@/app/actions/payments";
import { PAYMENT_METHODS, methodText } from "@/lib/format";
import { getT } from "@/lib/i18n/server";
import { toDateInput, today } from "@/lib/dates";
import { ChargePayFields, type ChargeOption } from "@/components/charge-pay-fields";

export async function PaymentForm({
  charges,
  wide = false,
}: {
  /** The charges that can be paid (each with its reference); a payment settles exactly one of them. */
  charges: ChargeOption[];
  wide?: boolean;
}) {
  const pair = wide ? "contents" : "grid grid-cols-2 gap-3";
  const { t } = await getT();
  if (charges.length === 0) return <p className="rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-700">{t("nothingToPay")}</p>;
  return (
    <ActionForm action={recordPayment} submitLabel={t("recordPaymentBtn")} resetOnSuccess cols={wide ? "pairs" : false}>
      <div className="col-span-full"><WaNote testid="payment-wa">{t("waNoteReceipt")}</WaNote></div>
      <div className={pair}>
        <ChargePayFields charges={charges} />
        <Field label={t("paidOn")}>
          <input className="input" type="date" name="paidOn" defaultValue={toDateInput(today())} required />
        </Field>
      </div>
      <div className={pair}>
        <Field label={t("method")}>
          <select className="input" name="method" defaultValue="UPI">
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {methodText(t, m)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("reference")}>
          <input className="input" name="reference" placeholder={t("referencePh")} />
        </Field>
      </div>
      <Field label={t("note")} className={wide ? "col-span-2 lg:col-span-1" : ""}>
        <input className="input" name="note" placeholder={t("optional")} />
      </Field>
    </ActionForm>
  );
}
