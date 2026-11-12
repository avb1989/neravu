"use client";

import { useTransition } from "react";
import { useT } from "@/lib/i18n/client";
import type { MsgKey } from "@/lib/i18n";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/ui";
import { addMaintenanceUpdate, approveMaintenanceCost, assignMaintenance, verifyMaintenanceCompletion } from "@/app/actions/complaints";

type StaffOption = { id: string; name: string };
export function MaintenanceTicketActions({ id, status, staff, role, approvalStatus, approvalLimit }: {
  id: string; status: string; staff: StaffOption[]; role: "OWNER" | "STAFF"; approvalStatus: string; approvalLimit: number;
}) {
  const T = useT();
  const [pending, start] = useTransition();
  return <div className="mt-4 space-y-3 border-t border-line pt-3">
    {approvalStatus === "PENDING" && role === "OWNER" && <div className="rounded-xl bg-amber-50 p-3 text-sm">
      <p className="font-semibold">{T("mtOwnerApproval")}</p>
      <p className="mt-1">{T("mtProposed", { limit: "₹" + approvalLimit.toLocaleString("en-IN") })}</p>
      <button type="button" className="btn-primary mt-2" disabled={pending} onClick={() => start(() => approveMaintenanceCost(id))}>{T("mtApprove")}</button>
    </div>}
    {approvalStatus !== "PENDING" && status !== "RESOLVED" && <>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">{T("mtAssignSummary")}</summary>
        <div className="pt-3">
          <ActionForm action={assignMaintenance.bind(null, id)} submitLabel={T("mtSaveAssign")} submitClassName="btn-primary btn-sm" cols>
            <Field label={T("mtInternalStaff")}>
              <select name="staffId" className="input" defaultValue="">
                <option value="">{T("mtChooseExternal")}</option>
                {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label={T("mtVendorName")}>
              <input name="vendorName" className="input" maxLength={120} placeholder={T("mtVendorPh")} />
            </Field>
            <Field label={T("mtVendorPhone")}>
              <input name="vendorPhone" className="input" inputMode="tel" maxLength={30} placeholder={T("mtWaPhonePh")} />
            </Field>
            <Field label={T("mtVisitWhen")}>
              <input name="scheduledAt" type="datetime-local" className="input" />
            </Field>
            <Field label={T("mtEstimateLabel")}>
              <input name="estimatedCost" type="number" min="0" step="1" className="input" />
            </Field>
            {role === "STAFF" && <p className="text-xs text-muted">{T("mtEstimateNote", { limit: "₹" + approvalLimit.toLocaleString("en-IN") })}</p>}
          </ActionForm>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">{T("mtRecordSummary")}</summary>
        <div className="pt-3">
          <ActionForm action={addMaintenanceUpdate.bind(null, id)} submitLabel={T("mtSaveUpdate")} submitClassName="btn-primary btn-sm">
            <Field label={T("mtUpdateLabel")}>
              <textarea name="message" className="input min-h-20" required maxLength={1000} placeholder={T("mtProgressPh2")} />
            </Field>
            <Field label={T("mtChangeStatus")}>
              <select name="status" className="input" defaultValue="">
                <option value="">{T("mtKeepStatus")}</option>
                {["ACKNOWLEDGED","ASSIGNED","SCHEDULED","IN_PROGRESS","ON_HOLD","COMPLETED","REOPENED"].map(s => <option key={s} value={s}>{T(`cmp_${s}` as MsgKey)}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tenantVisible" defaultChecked /> {T("mtShowTenant")}</label>
          </ActionForm>
        </div>
      </details>
    </>}
    {status === "COMPLETED" && <details open>
      <summary className="cursor-pointer text-sm font-semibold text-brand-700">{T("mtVerifySummary")}</summary>
      <div className="pt-3">
        <ActionForm action={verifyMaintenanceCompletion.bind(null, id)} submitLabel={T("mtVerifyBtn")} submitClassName="btn-primary btn-sm">
          <Field label={T("mtWhatDone")}>
            <textarea name="completionNote" className="input min-h-20" required maxLength={1000} />
          </Field>
          <Field label={T("mtActualCost")}>
            <input name="actualCost" type="number" min="0" step="1" className="input" />
          </Field>
        </ActionForm>
      </div>
    </details>}
  </div>;
}
