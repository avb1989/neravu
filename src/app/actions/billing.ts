"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { tooMany } from "@/lib/throttle";
import { appOrigin } from "@/lib/url";
import { createBillingLink } from "@/lib/razorpay";
import { billingPayable, pricePerPg } from "@/lib/neravu-billing";
import { invoiceAmount, isMonthChoice } from "@/lib/billing-rules";

/** The owner taps Pay: makes a payment link on Neravu's Razorpay for the chosen months and returns it to open. */
export async function startBillingPayment(months: number): Promise<{ url?: string; error?: string }> {
  const owner = await requireOwner({ ignoreLock: true }); // a late owner must still be able to pay
  const { t } = await getT();
  if (!isMonthChoice(months)) return { error: t("billError") };
  if (await tooMany(`bill-pay:${owner.id}`, 8, 15 * 60 * 1000)) return { error: t("tryAgainLater") };
  const price = await pricePerPg();
  if (price === null || !billingPayable()) return { error: t("billNotReady") };
  const pgCount = await db.property.count({ where: { ownerId: owner.id } });
  if (pgCount < 1) return { error: t("billNoPg") };
  const amount = invoiceAmount(pgCount, price, months);
  const inv = await db.billingInvoice.create({ data: { ownerId: owner.id, months, pgCount, pricePerPg: price, amount } });
  try {
    const { url } = await createBillingLink({
      invoiceId: inv.id,
      amountRupees: amount,
      name: owner.name,
      phone: owner.phone,
      description: `Neravu · ${pgCount} PG × ${months} month${months > 1 ? "s" : ""}`,
      callbackUrl: `${await appOrigin()}/billing?paid=1`,
    });
    await db.billingInvoice.update({ where: { id: inv.id }, data: { linkUrl: url } });
    revalidatePath("/billing");
    return { url };
  } catch {
    await db.billingInvoice.delete({ where: { id: inv.id } }).catch(() => undefined);
    return { error: t("billError") };
  }
}
