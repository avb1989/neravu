"use client";

import { useTransition } from "react";
import { useT } from "@/lib/i18n/client";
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
      <p className="font-semibold">Owner approval required</p>
      <p className="mt-1">Caretaker has proposed an assignment above the ₹{approvalLimit.toLocaleString("en-IN")} approval limit.</p>
      <button type="button" className="btn-primary mt-2" disabled={pending} onClick={() => start(() => approveMaintenanceCost(id))}>Approve work</button>
    </div>}
    {approvalStatus !== "PENDING" && status !== "RESOLVED" && <>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">Assign / change fixer</summary>
        <div className="pt-3">
          <ActionForm action={assignMaintenance.bind(null, id)} submitLabel="Save assignment" submitClassName="btn-primary btn-sm" cols>
            <Field label="Internal staff (optional)">
              <select name="staffId" className="input" defaultValue="">
                <option value="">Choose external fixer below</option>
                {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="External fixer / vendor name">
              <input name="vendorName" className="input" maxLength={120} placeholder={T("mtVendorPh")} />
            </Field>
            <Field label="Fixer WhatsApp / calling number">
              <input name="vendorPhone" className="input" inputMode="tel" maxLength={30} placeholder={T("mtOptional")} />
            </Field>
            <Field label="Visit date and time">
              <input name="scheduledAt" type="datetime-local" className="input" />
            </Field>
            <Field label="Estimated cost (₹)">
              <input name="estimatedCost" type="number" min="0" step="1" className="input" />
            </Field>
            {role === "STAFF" && <p className="text-xs text-muted">Estimates above ₹{approvalLimit.toLocaleString("en-IN")} need owner approval.</p>}
          </ActionForm>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">Record progress update</summary>
        <div className="pt-3">
          <ActionForm action={addMaintenanceUpdate.bind(null, id)} submitLabel="Save update" submitClassName="btn-primary btn-sm">
            <Field label="Update">
              <textarea name="message" className="input min-h-20" required maxLength={1000} placeholder={T("mtProgressPh2")} />
            </Field>
            <Field label="Change status">
              <select name="status" className="input" defaultValue="">
                <option value="">Keep current status</option>
                {["ACKNOWLEDGED","ASSIGNED","SCHEDULED","IN_PROGRESS","ON_HOLD","COMPLETED","REOPENED"].map(s => <option key={s} value={s}>{s.replaceAll("_"," ")}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="tenantVisible" defaultChecked /> Show update to tenant</label>
          </ActionForm>
        </div>
      </details>
    </>}
    {status === "COMPLETED" && <details open>
      <summary className="cursor-pointer text-sm font-semibold text-brand-700">Verify completed work</summary>
      <div className="pt-3">
        <ActionForm action={verifyMaintenanceCompletion.bind(null, id)} submitLabel="Verify and resolve" submitClassName="btn-primary btn-sm">
          <Field label="What was done?">
            <textarea name="completionNote" className="input min-h-20" required maxLength={1000} />
          </Field>
          <Field label="Actual cost (₹)">
            <input name="actualCost" type="number" min="0" step="1" className="input" />
          </Field>
        </ActionForm>
      </div>
    </details>}
  </div>;
}
