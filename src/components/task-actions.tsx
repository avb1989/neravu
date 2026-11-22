"use client";

import { useTransition } from "react";
import { markReminded } from "@/app/actions/reminders";
import { skipTask } from "@/app/actions/tasks";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { ActionForm } from "@/components/action-form";
import { SheetButton } from "@/components/sheet";
import { SKIP_REASONS } from "@/lib/tasks-rules";
import { WhatsAppIcon } from "@/components/icons";

/** Open WhatsApp with the reminder written, and note the time the reminder was sent. */
export function RemindNow({ tenantId, href, big = false }: { tenantId: string; href: string; big?: boolean }) {
  const t = useT();
  const [, start] = useTransition();
  return (
    <button
      type="button"
      className={big ? "btn-wa" : "btn-wa btn-sm"}
      data-testid="task-remind"
      onClick={() => {
        window.open(href, "_blank", "noopener");
        start(() => markReminded(tenantId));
      }}
    >
      <WhatsAppIcon className="h-4 w-4" /> {t("tkRemindNow")}
    </button>
  );
}

/** The reasons form for "I can't do this today": a reason is required. */
export function SkipForm({ id }: { id: string }) {
  const t = useT();
  return (
    <ActionForm action={skipTask.bind(null, id)} submitLabel={t("tkSkipSend")} submitClassName="btn-secondary">
      <p className="text-sm text-muted">{t("tkSkipWhy")}</p>
      <div className="flex flex-col gap-2">
        {SKIP_REASONS.map((r) => (
          <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line px-3 py-2 text-base has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input type="radio" name="reason" value={r} required className="h-5 w-5" />
            {t(`tkReason_${r}`)}
          </label>
        ))}
      </div>
      <input name="note" className="input" maxLength={200} placeholder={t("tkSkipNote")} />
    </ActionForm>
  );
}

/** "I can't do this today": a reason is required. */
export function SkipTask({ id, title }: { id: string; title: string }) {
  const t = useT();
  return (
    <SheetButton label={t("tkCant")} title={title} className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-muted underline hover:text-red-700" testid="task-skip">
      <SkipForm id={id} />
    </SheetButton>
  );
}

/** One button on a payment task row that says what is inside: "Paid or can't do". It holds Paid cash, Paid by UPI and the reasons form. */
export function TaskMore({ id, title, children }: { id: string; title: string; children?: ReactNode }) {
  const t = useT();
  return (
    <SheetButton label={t("tkMorePaid")} title={title} className="btn-secondary btn-sm" testid="task-more">
      {children}
      <div className={children ? "mt-5 border-t border-line pt-4" : ""}>
        <h3 className="mb-2 text-base font-bold text-brand-900">{t("tkCant")}</h3>
        <SkipForm id={id} />
      </div>
    </SheetButton>
  );
}
