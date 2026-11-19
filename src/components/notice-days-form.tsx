"use client";

import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { WaNote } from "@/components/wa-note";
import { saveNoticeDays } from "@/app/actions/settings";
import { useT } from "@/lib/i18n/client";

/**
 * The notice period setting. A different number changes the rent agreement, and every tenant who is staying is told on WhatsApp:
 * so the owner is asked first, with how many will be told.
 */
export function NoticeDaysForm({ current, staying }: { current: number; staying: number }) {
  const t = useT();
  return (
    <ActionForm
      action={saveNoticeDays}
      submitLabel={t("save")}
      beforeSubmit={(fd) => Number(fd.get("noticeDays")) === current || staying === 0 || window.confirm(t("noticeConfirm", { n: staying }))}
    >
      <Field label={t("noticeLabel")} hint={t("noticeHint")}>
        <input name="noticeDays" type="number" inputMode="numeric" min={1} max={90} step={1} className="input" required defaultValue={current} data-testid="notice-days" />
      </Field>
      <p className="text-sm text-muted">{t("noticeChangeNote")}</p>
      <WaNote testid="notice-wa">{t("noticeConfirm", { n: staying })}</WaNote>
    </ActionForm>
  );
}
