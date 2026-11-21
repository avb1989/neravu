import Link from "next/link";
import { getT } from "@/lib/i18n/server";

/** The two tabs of the payments area: what came in, and the bank check. The bank check tab carries how many payments wait for it. */
export async function PaymentsTabs({ active, bankWaiting }: { active: "payments" | "bank"; bankWaiting: number }) {
  const { t } = await getT();
  const tab = (on: boolean) => `relative flex-1 border-b-[3px] px-3 py-3 text-center text-base font-semibold whitespace-nowrap ${on ? "border-brand-600 text-brand-700" : "border-transparent text-muted"}`;
  return (
    <nav className="no-print -mx-4 mb-4 flex border-b border-line bg-white px-4 sm:mx-0 sm:rounded-t-xl" role="tablist" aria-label={t("paymentsTitle")} data-testid="payments-tabs">
      <Link href="/payments" role="tab" aria-selected={active === "payments"} className={tab(active === "payments")} data-testid="tab-payments">
        {t("ptTabPayments")}
      </Link>
      <Link href="/payments/bank-check" role="tab" aria-selected={active === "bank"} className={tab(active === "bank")} data-testid="tab-bank-check">
        {t("ptTabBank")}
        {bankWaiting > 0 && <span className="ml-1.5 inline-block min-w-5 rounded-full bg-marigold-100 px-1.5 text-center text-xs font-bold text-marigold-700" data-testid="bank-waiting-badge">{bankWaiting}</span>}
      </Link>
    </nav>
  );
}
