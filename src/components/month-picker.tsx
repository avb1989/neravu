import Link from "next/link";
import { fmtPeriod } from "@/lib/format";
import { shiftPeriod } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import { MonthInput } from "@/components/month-input";

/** Prev / next month switcher driven by a `?month=YYYY-MM` query param. Tap the month to pick any year and month. */
export async function MonthPicker({ base, month }: { base: string; month: string }) {
  const { t, lang } = await getT();
  const sep = base.includes("?") ? "&" : "?";
  return (
    <div className="inline-flex max-w-full items-center rounded-xl bg-white ring-1 ring-line">
      <Link href={`${base}${sep}month=${shiftPeriod(month, -1)}`} className="grid h-11 w-11 shrink-0 place-items-center text-muted hover:text-ink" aria-label={t("prevMonth")}>
        ←
      </Link>
      <MonthInput base={base} month={month} label={fmtPeriod(month, lang)} />
      <Link href={`${base}${sep}month=${shiftPeriod(month, 1)}`} className="grid h-11 w-11 shrink-0 place-items-center text-muted hover:text-ink" aria-label={t("nextMonth")}>
        →
      </Link>
    </div>
  );
}
