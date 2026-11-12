"use client";

import { useState } from "react";
import { Field } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export type ChargeOption = { id: string; label: string; open: number };

/** Pick which charge is being paid (each has its own reference) and the amount; the amount starts as what is open. */
export function ChargePayFields({ charges, className = "" }: { charges: ChargeOption[]; className?: string }) {
  const t = useT();
  const [id, setId] = useState(charges[0]?.id ?? "");
  const cur = charges.find((c) => c.id === id);
  const [amount, setAmount] = useState(String(cur?.open ?? ""));
  return (
    <>
      <Field label={t("paymentFor")} className={`col-span-2 lg:col-span-1 ${className}`}>
        <select
          className="input"
          name="chargeId"
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setAmount(String(charges.find((c) => c.id === e.target.value)?.open ?? ""));
          }}
          required
        >
          {charges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("amount")}>
        <input className="input" name="amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
      </Field>
    </>
  );
}
