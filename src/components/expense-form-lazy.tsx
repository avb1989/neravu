"use client";

import dynamic from "next/dynamic";

// The expense form (photo, voice, scan) is only needed once someone taps "Add expense".
// Loading it then, not with the page, keeps the Expenses screen light on slow phones.
export const ExpenseForm = dynamic(() => import("@/components/expense-form").then((m) => m.ExpenseForm), {
  ssr: false,
  loading: () => <p className="py-6 text-center text-sm text-muted">…</p>,
});
