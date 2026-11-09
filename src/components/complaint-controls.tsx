"use client";

import { useTransition } from "react";
import { deleteComplaint, setComplaintStatus } from "@/app/actions/complaints";
import { useT } from "@/lib/i18n/client";
import type { MsgKey } from "@/lib/i18n";

const STATUSES = ["OPEN", "ACKNOWLEDGED", "ASSIGNED", "SCHEDULED", "IN_PROGRESS", "ON_HOLD", "REOPENED"] as const;

export function ComplaintControls({ id, status, canDelete = true }: { id: string; status: string; canDelete?: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="input !w-auto"
        aria-label={t("statusLabel")}
        defaultValue={status}
        disabled={pending || status === "COMPLETED" || status === "RESOLVED"}
        onChange={(e) => start(() => setComplaintStatus(id, e.target.value))}
      >
        {STATUSES.map((s) => (
          <option key={s} value={s}>
            {(["OPEN", "IN_PROGRESS", "RESOLVED"] as string[]).includes(s) ? t(`cmp_${s}` as MsgKey) : s.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      {canDelete && (
        <button
          type="button"
          className="btn-danger btn-sm"
          disabled={pending}
          onClick={() => window.confirm(t("deleteComplaintConfirm")) && start(() => deleteComplaint(id))}
        >
          {t("delete")}
        </button>
      )}
    </div>
  );
}
