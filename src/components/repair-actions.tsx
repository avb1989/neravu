"use client";

import { useState, useTransition } from "react";
import { ActionForm } from "@/components/action-form";
import { SheetButton } from "@/components/sheet";
import { PhotoPick } from "@/components/photo-pick";
import { useT } from "@/lib/i18n/client";
import { closeRepair, closeRepairNoCost, forwardRepair, markRepairOpen, reopenRepair } from "@/app/actions/repairs";
import { deleteComplaint } from "@/app/actions/complaints";
import { waLink } from "@/lib/repairs";
import { WaNote } from "@/components/wa-note";

export type SavedFixer = { id: string; name: string; phone: string; trade: string | null };

/**
 * Forward the problem to a fixer the staff member has already phoned. Their own WhatsApp opens with the message ready (it
 * carries a link to the photos, video and voice note, and never the tenant); the repair becomes "Fixer assigned" by itself.
 */
export function ForwardRepair({ id, message, fixers, again = false }: { id: string; message: string; fixers: SavedFixer[]; again?: boolean }) {
  const t = useT();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [trade, setTrade] = useState("");
  const digits = phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  return (
    <SheetButton label={again ? t("rpForwardAgain") : t("rpForward")} title={t("rpForwardTitle")} className={again ? "btn-secondary btn-sm" : "btn-primary btn-sm"} testid={`forward-${id}`}>
      <p className="mb-3 text-sm text-muted">{t("rpForwardHint")}</p>
      {fixers.length > 0 && (
        <div className="mb-3">
          <p className="label">{t("rpSaved")}</p>
          <div className="flex flex-wrap gap-2" data-testid="saved-fixers">
            {fixers.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${digits === f.phone ? "bg-brand-600 text-white ring-brand-600" : "bg-white ring-line"}`}
                onClick={() => {
                  setName(f.name);
                  setPhone(f.phone);
                  setTrade(f.trade ?? "");
                }}
              >
                {f.name}
                {f.trade ? ` · ${f.trade}` : ""}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="mb-3"><WaNote testid="repair-fwd-wa">{t("waNoteRepairFwd")}</WaNote></div>
      <ActionForm
        action={forwardRepair.bind(null, id)}
        submitLabel={t("rpForwardBtn")}
        // Runs in the tap itself, so the browser lets it open WhatsApp.
        beforeSubmit={() => {
          if (!name.trim() || digits.length !== 10) return true; // the server shows the message
          window.open(waLink(digits, message), "_blank", "noopener,noreferrer");
          return true;
        }}
      >
        <label className="block">
          <span className="label">{t("rpFixerName")}</span>
          <input name="name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
        </label>
        <label className="block">
          <span className="label">{t("rpFixerPhone")}</span>
          <input name="phone" className="input" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} required />
        </label>
        <label className="block">
          <span className="label">{t("rpFixerTrade")}</span>
          <input name="trade" className="input" value={trade} onChange={(e) => setTrade(e.target.value)} maxLength={60} />
        </label>
      </ActionForm>
    </SheetButton>
  );
}

/**
 * Closing needs the bill or payment photo, the amount and a comment. Closing with no cost is possible, after a warning that the
 * PG's profit can go wrong if someone was paid.
 */
export function CloseRepair({ id, pg }: { id: string; pg: string }) {
  const t = useT();
  const [noCost, setNoCost] = useState(false);
  const [comment, setComment] = useState("");
  const [amount, setAmount] = useState("");
  const [hasPhoto, setHasPhoto] = useState(false);
  const [paidBy, setPaidBy] = useState<"CASH" | "OTHER">("CASH");
  const complete = comment.trim().length > 0 && Number(amount.replace(/[,₹\s]/g, "")) > 0 && hasPhoto;
  return (
    <SheetButton label={t("rpClose")} title={t("rpCloseTitle")} className="btn-primary btn-sm" testid={`close-${id}`}>
      {!noCost ? (
        <>
          <p className="mb-3 text-sm text-muted">{t("rpCloseHint")}</p>
          <div className="mb-3"><WaNote testid="repair-close-wa">{t("waNoteRepairClose")}</WaNote></div>
          <ActionForm action={closeRepair.bind(null, id)} submitLabel={t("rpCloseBtn")} submitDisabled={!complete}>
            <div>
              <span className="label">{t("rpPhoto")}</span>
              <PhotoPick name="photo" label={t("takePhoto")} testid="repair-photo" onPick={setHasPhoto} />
            </div>
            <label className="block">
              <span className="label">{t("rpAmount")}</span>
              <input name="amount" className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </label>
            <fieldset>
              <legend className="label">{t("mnPaidFrom")}</legend>
              <div className="flex flex-wrap gap-2">
                {(["CASH", "OTHER"] as const).map((v) => (
                  <label key={v} className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${paidBy === v ? "bg-brand-600 text-white ring-brand-600" : "bg-white ring-line"}`}>
                    <input type="radio" name="paidBy" value={v} className="sr-only" checked={paidBy === v} onChange={() => setPaidBy(v)} />
                    {v === "CASH" ? t("mnPaidCash") : t("mnPaidOther")}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="label">{t("rpComment")}</span>
              <textarea name="comment" className="input min-h-20" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("rpCommentPh")} maxLength={500} required />
            </label>
            {!complete && <p className="text-xs text-muted" data-testid="close-need">{t("rpNeedAll")}</p>}
          </ActionForm>
          <button type="button" className="mt-3 text-sm text-muted underline" onClick={() => setNoCost(true)} data-testid="close-nocost-link">
            {t("rpNoCost")}
          </button>
        </>
      ) : (
        <>
          <p className="mb-3 rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700" role="alert" data-testid="nocost-warning">
            {t("rpNoCostWarn", { pg })}
          </p>
          <div className="mb-3"><WaNote testid="repair-nocost-wa">{t("waNoteRepairClose")}</WaNote></div>
          <ActionForm action={closeRepairNoCost.bind(null, id)} submitLabel={t("rpNoCostBtn")} submitClassName="btn-secondary" submitDisabled={comment.trim().length === 0}>
            <label className="block">
              <span className="label">{t("rpComment")}</span>
              <textarea name="comment" className="input min-h-20" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("rpCommentPh")} maxLength={500} required />
            </label>
          </ActionForm>
          <button type="button" className="mt-3 text-sm text-muted underline" onClick={() => setNoCost(false)}>
            {t("rpBack")}
          </button>
        </>
      )}
    </SheetButton>
  );
}

/** Small reversible buttons: back to Open, reopen, and (owner only) delete. */
export function RepairQuick({ id, status, canManage, canDelete }: { id: string; status: string; canManage: boolean; canDelete: boolean }) {
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <>
      {canManage && status === "FIXER_ASSIGNED" && (
        <button type="button" className="btn-secondary btn-sm" disabled={pending} onClick={() => start(async () => void (await markRepairOpen(id)))} data-testid={`back-open-${id}`}>
          {t("rpBackOpen")}
        </button>
      )}
      {canManage && status === "CLOSED" && (
        <button type="button" className="btn-secondary btn-sm" disabled={pending} onClick={() => start(async () => void (await reopenRepair(id)))} data-testid={`reopen-${id}`}>
          {t("rpReopen")}
        </button>
      )}
      {canDelete && (
        <button type="button" className="btn-danger btn-sm" disabled={pending} onClick={() => window.confirm(t("deleteComplaintConfirm")) && start(async () => void (await deleteComplaint(id)))}>
          {t("delete")}
        </button>
      )}
    </>
  );
}
