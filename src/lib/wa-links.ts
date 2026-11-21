import { makeT } from "./i18n";
import type { Lang } from "./i18n/core";
import { fmtDate, methodText, rupees, whatsappNumber } from "./format";

// WhatsApp click-to-chat links. They are written in the tenant's own language, which can differ from the screen's,
// so they need the whole message catalogue and stay on the server (format.ts is also used by phone-side code).

/** WhatsApp click-to-chat link with a polite, pre-filled rent reminder in the tenant's language. */
export function reminderLink(opts: {
  phone: string;
  tenantName: string;
  amount: number;
  propertyName: string;
  since?: Date | null;
  payUrl?: string;
  lang?: Lang;
}): string {
  const t = makeT(opts.lang ?? "en");
  const first = opts.tenantName.split(" ")[0];
  const since = opts.since ? t("rmSince", { date: fmtDate(opts.since, opts.lang) }) : "";
  const text =
    t("rmHello", { name: first, pg: opts.propertyName, amt: rupees(opts.amount), since }) +
    (opts.payUrl ? t("rmPayOnline", { url: opts.payUrl }) : "") +
    t("rmThanks");
  return `https://wa.me/${whatsappNumber(opts.phone)}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp welcome message for a newly added tenant: how to pay, who to call, house rules. */
export function welcomeLink(opts: {
  phone: string;
  tenantName: string;
  propertyName: string;
  ownerPhone?: string | null;
  rules?: string | null;
  payUrl?: string;
  lang?: Lang;
}): string {
  const t = makeT(opts.lang ?? "en");
  const text =
    t("welHello", { name: opts.tenantName.split(" ")[0], pg: opts.propertyName }) +
    (opts.payUrl ? t("welPay", { url: opts.payUrl }) : "") +
    (opts.ownerPhone ? t("welCall", { phone: opts.ownerPhone }) : "") +
    (opts.rules ? t("welRules", { rules: opts.rules }) : "");
  return `https://wa.me/${whatsappNumber(opts.phone)}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp click-to-chat receipt, for when automatic receipts are not connected. */
export function receiptLink(opts: { phone: string; tenantName: string; amount: number; propertyName: string; paidOn: Date; method: string; no: number; outstanding: number; lang?: Lang }): string {
  const t = makeT(opts.lang ?? "en");
  const text = t("rcptWaText", {
    pg: opts.propertyName,
    amt: rupees(opts.amount),
    name: opts.tenantName,
    when: `${fmtDate(opts.paidOn, opts.lang)} (${methodText(t, opts.method)}, #${opts.no})`,
    balance: opts.outstanding > 0 ? t("rcptStillDue", { amt: rupees(opts.outstanding) }) : t("rcptAllClear"),
  });
  return `https://wa.me/${whatsappNumber(opts.phone)}?text=${encodeURIComponent(text)}`;
}

