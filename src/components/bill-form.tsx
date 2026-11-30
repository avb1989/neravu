"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { Field } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { BILL_EVERY, BILL_TEMPLATES } from "@/lib/bills";
import { EXPENSE_CATEGORIES } from "@/lib/format";
import type { MsgKey } from "@/lib/i18n/messages";

export type BillDefaults = { name: string; category: string; everyMonths: number; amount: number; nextDue: string; remindDays: number; propertyId: string; note: string; periodStart?: string; periodEnd?: string };

/**
 * Add or change a bill. Adding starts with the ready-made bills (electricity, internet, licence ...): picking one fills in the name, how often
 * and what it is counted under, so the owner only adds the amount and the date. Everything stays editable.
 */
export function BillForm({ action, defaults, properties, isNew, categoryLabels, highlight = [], submitLabel, children }: { action: FormAction; defaults: BillDefaults; properties: { id: string; name: string }[]; isNew: boolean; categoryLabels: Record<string, string>; /** Fields to show in yellow: a bill photo was read and the reader was not sure of these. */ highlight?: string[]; /** What the Save button says (default: Save). */ submitLabel?: string; /** Extra things inside the form, after the fields (hidden values, a "paid" choice). */ children?: ReactNode }) {
  const t = useT();
  const [v, setV] = useState(defaults);
  const [picked, setPicked] = useState<string | null>(null);
  const set = (patch: Partial<BillDefaults>) => setV((x) => ({ ...x, ...patch }));
  const warn = (k: string) => (highlight.includes(k) ? " !border-marigold-400 !bg-marigold-100/60 ring-2 ring-marigold-400/40" : "");
  return (
    <ActionForm action={action} submitLabel={submitLabel ?? t("billSave")}>
      {isNew && (
        <div>
          <p className="label">{t("billPick")}</p>
          <div className="flex flex-wrap gap-2" data-testid="bill-templates">
            {BILL_TEMPLATES.map((tp) => (
              <button
                key={tp.id}
                type="button"
                aria-pressed={picked === tp.id}
                data-testid={`bill-tpl-${tp.id}`}
                className={`btn-sm ${picked === tp.id ? "btn-primary" : "btn-secondary"}`}
                onClick={() => {
                  setPicked(tp.id);
                  set({ name: tp.id === "other" ? "" : t(`billTpl_${tp.id}` as MsgKey), category: tp.category, everyMonths: tp.every });
                }}
              >
                {picked === tp.id && <span aria-hidden>✓ </span>}
                {t(`billTpl_${tp.id}` as MsgKey)}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label={t("billName")}>
        <input className="input" name="name" required maxLength={80} value={v.name} onChange={(e) => set({ name: e.target.value })} data-testid="bill-name" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("billEvery")}>
          <select className={`input${warn("every")}`} name="everyMonths" value={v.everyMonths} onChange={(e) => set({ everyMonths: Number(e.target.value) })} data-testid="bill-every">
            {BILL_EVERY.map((n) => (
              <option key={n} value={n}>
                {t(`billEvery${n}` as MsgKey)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("billAmount")} hint={t("billAmountHint")}>
          <input className={`input${warn("amount")}`} name="amount" inputMode="numeric" value={v.amount ? String(v.amount) : ""} onChange={(e) => set({ amount: Number(e.target.value.replace(/\D/g, "") || 0) })} data-testid="bill-amount" />
        </Field>
        <Field label={t("billNextDue")}>
          <input className={`input${warn("due")}`} type="date" name="nextDue" required value={v.nextDue} onChange={(e) => set({ nextDue: e.target.value })} data-testid="bill-due" />
        </Field>
        <Field label={t("billRemind")}>
          <input className="input" name="remindDays" inputMode="numeric" value={String(v.remindDays)} onChange={(e) => set({ remindDays: Number(e.target.value.replace(/\D/g, "") || 0) })} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("billPeriodFrom")} hint={t("billPeriodHint")}>
          <input className="input" type="date" name="periodStart" value={v.periodStart ?? ""} onChange={(e) => set({ periodStart: e.target.value })} data-testid="bill-period-from" />
        </Field>
        <Field label={t("billPeriodTo")}>
          <input className="input" type="date" name="periodEnd" value={v.periodEnd ?? ""} onChange={(e) => set({ periodEnd: e.target.value })} data-testid="bill-period-to" />
        </Field>
      </div>
      <Field label={t("billProperty")}>
        <select className="input" name="propertyId" value={v.propertyId} onChange={(e) => set({ propertyId: e.target.value })}>
          <option value="">{t("billPropAll")}</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("billCategory")}>
        <select className={`input${warn("category")}`} name="category" value={v.category} onChange={(e) => set({ category: e.target.value })} data-testid="bill-category">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {categoryLabels[c] ?? c}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("billNote")}>
        <input className="input" name="note" maxLength={300} value={v.note} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      {children}
    </ActionForm>
  );
}
