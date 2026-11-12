"use client";

import { useState, useTransition } from "react";
import { deleteStaff, resetStaffPassword, setStaffActive, setStaffRoles } from "@/app/actions/staff";
import { STAFF_ROLES, type StaffRole } from "@/lib/permissions";
import type { MsgKey } from "@/lib/i18n";
import { useT } from "@/lib/i18n/client";

export function StaffControls({ id, active, roles, isOwner }: { id: string; active: boolean; roles: StaffRole[]; isOwner: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string }>();
  const [picked, setPicked] = useState<StaffRole[]>(roles);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={active ? "btn-secondary btn-sm" : "btn-primary btn-sm"} disabled={pending} onClick={() => start(() => setStaffActive(id, !active))}>
          {active ? t("staffSwitchOff") : t("staffSwitchOn")}
        </button>
        <button type="button" className="btn-danger btn-sm" disabled={pending} onClick={() => window.confirm(t("staffDeleteConfirm")) && start(() => deleteStaff(id))}>
          {t("staffDelete")}
        </button>
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await resetStaffPassword(id, pw);
            setMsg(r);
            if (r.ok) setPw("");
          });
        }}
      >
        <input className="input !w-44 !py-1.5" type="text" autoComplete="off" aria-label={t("staffNewPw")} placeholder={t("staffNewPw")} value={pw} onChange={(e) => setPw(e.target.value)} />
        <button type="submit" className="btn-secondary btn-sm" disabled={pending || pw.length === 0}>
          {t("staffSetPw")}
        </button>
      </form>
      {isOwner && (
        <div className="flex flex-wrap items-center gap-3">
          {STAFF_ROLES.map((r) => (
            <label key={r} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={picked.includes(r)} onChange={(e) => setPicked(e.target.checked ? [...picked, r] : picked.filter((x) => x !== r))} />
              {t(`role_${r}` as MsgKey)}
            </label>
          ))}
          <button type="button" className="btn-secondary btn-sm" disabled={pending} onClick={() => start(async () => setMsg(await setStaffRoles(id, picked)))}>
            {t("staffRolesSave")}
          </button>
        </div>
      )}
      {msg?.ok && <p role="status" className="text-xs text-brand-700">{msg.ok}</p>}
      {msg?.error && <p role="alert" className="text-xs text-red-700">{msg.error}</p>}
    </div>
  );
}
