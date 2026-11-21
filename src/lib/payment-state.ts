// The one word a payment shows everywhere in the payments screens (the same words My PG uses):
// confirmed, waiting to be confirmed, or not found in the bank statement.
export type PaymentState = "CONFIRMED" | "WAITING" | "NOT_FOUND" | "REFUND";

export function paymentState(p: { amount: number; reconciledAt: Date | null; bankStatus: string | null }): PaymentState {
  if (p.amount < 0) return "REFUND";
  if (p.reconciledAt) return "CONFIRMED";
  if (p.bankStatus === "MISSING" || p.bankStatus === "SHORT") return "NOT_FOUND";
  return "WAITING";
}

/** Payments that need the owner's OK: not confirmed yet, and not already found missing by a bank check. A fresh object each time (Prisma wants that). */
// (A plain "NOT IN" would drop rows whose bankStatus is empty, which are exactly the ones waiting.)
export const waitingWhere = () => ({ amount: { gt: 0 }, reconciledAt: null, OR: [{ bankStatus: null }, { bankStatus: { notIn: ["MISSING", "SHORT"] } }] });

/** Payments a bank check found missing or short. */
export const notFoundWhere = () => ({ amount: { gt: 0 }, reconciledAt: null, bankStatus: { in: ["MISSING", "SHORT"] } });

/** Payments a bank statement can settle: UPI, not confirmed yet, and not already judged (or judged but unreadable). Same rule the bank check uses. */
export const bankWaitingWhere = () => ({
  amount: { gt: 0 },
  reconciledAt: null,
  method: "UPI",
  AND: [
    { OR: [{ externalId: null }, { externalId: { startsWith: "wa:" } }] },
    { OR: [{ bankStatus: null }, { bankStatus: "AMOUNT_UNREAD" }, { bankStatus: "NO_UTR" }] },
  ],
});
