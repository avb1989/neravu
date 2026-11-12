"use client";

import { useTransition } from "react";
import { shareFixerUpdate } from "@/app/actions/complaints";
import { useT } from "@/lib/i18n/client";

/** The caretaker or manager passes a fixer's message on to the tenant. */
export function TellTenantButton({ updateId }: { updateId: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn-secondary btn-sm mt-1" disabled={pending} onClick={() => start(() => shareFixerUpdate(updateId))}>
      {pending ? "…" : t("cmpTellTenant")}
    </button>
  );
}
