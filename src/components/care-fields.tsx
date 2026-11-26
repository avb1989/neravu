"use client";

import { useActionState, useEffect, useRef, useState, startTransition } from "react";
import { DropZone, dropButtonClass } from "@/components/drop-zone";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";
import { EXPENSE_CATEGORIES, categoryText } from "@/lib/format";
import { addBillToEntry, addCareEntry } from "@/app/actions/care";
import type { FormAction, FormState } from "@/components/action-form";
import type { CareGuess } from "@/lib/care-rules";
import type { MsgKey } from "@/lib/i18n";

export type CareOptions = {
  checklists: { id: string; title: string }[];
  jobs: { id: string; title: string; vendorName: string | null }[];
  assets: { id: string; name: string }[];
};
export type CareInitial = {
  kind?: string;
  checklistId?: string;
  jobId?: string;
  amount?: number | null;
  vendor?: string | null;
  isBill?: boolean;
  nextDate?: string | null;
  billDate?: string | null;
  category?: string | null;
  title?: string | null;
  assetId?: string;
  assetField?: string;
  assetDate?: string | null;
};

const KINDS = ["HOUSEKEEPING", "SERVICE", "EXPENSE", "PROBLEM", "EQUIPMENT"] as const;

/**
 * Pick what an entry is, then only the fields that type needs. Fields Neravu filled in from the photo
 * are marked, and every one can be changed before saving.
 */
export function CareFields({ options, initial = {}, auto = [], hasPhoto }: { options: CareOptions; initial?: CareInitial; auto?: string[]; hasPhoto: boolean }) {
  const t = useT();
  const [kind, setKind] = useState(initial.kind ?? "");
  const kinds = KINDS.filter((k) => (k === "HOUSEKEEPING" ? options.checklists.length : k === "SERVICE" ? options.jobs.length : k === "EQUIPMENT" ? options.assets.length : true));
  const mark = (f: string) => (auto.includes(f) ? "ring-2 ring-marigold-400" : "");
  const autoNote = (f: string) => (auto.includes(f) ? <span className="ml-1 text-xs font-semibold text-marigold-700">{t("clAuto")}</span> : null);
  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="label">{t("clWhatFor")}</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {kinds.map((k) => (
            <label key={k} className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-line ${kind === k ? "bg-brand-600 text-white ring-brand-600" : "bg-white"} ${initial.kind === k && auto.includes("kind") ? "outline-2 outline-marigold-400" : ""}`}>
              <input type="radio" name="kind" value={k} className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
              {kind === k ? "✓ " : ""}
              {t(`clKind_${k}` as MsgKey)}
            </label>
          ))}
        </div>
      </fieldset>

      {kind === "HOUSEKEEPING" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">{t("clChecklist")}{autoNote("checklistId")}</span>
            <select name="checklistId" className={`input ${mark("checklistId")}`} defaultValue={initial.checklistId ?? options.checklists[0]?.id}>
              {options.checklists.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input type="checkbox" name="tickAll" className="h-5 w-5" />
            {t("clTickAll")}
          </label>
        </div>
      )}

      {kind === "SERVICE" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="label">{t("clService")}{autoNote("jobId")}</span>
            <select name="jobId" className={`input ${mark("jobId")}`} defaultValue={initial.jobId ?? options.jobs[0]?.id}>
              {options.jobs.map((j) => (
                <option key={j.id} value={j.id}>{j.title}</option>
              ))}
            </select>
          </label>
          <Money initial={initial} mark={mark} autoNote={autoNote} />
          <label className="block">
            <span className="label">{t("clVendor")}{autoNote("vendor")}</span>
            <input name="vendor" className={`input ${mark("vendor")}`} defaultValue={initial.vendor ?? ""} maxLength={120} />
          </label>
          <label className="block">
            <span className="label">{t("clNextDate")}{autoNote("nextDate")}</span>
            <input name="nextDate" type="date" className={`input ${mark("nextDate")}`} defaultValue={initial.nextDate ?? ""} />
            <span className="text-xs text-muted">{t("clNextDateHint")}</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="addExpense" className="h-5 w-5" defaultChecked />
            {t("svcAddExpense")}
          </label>
          {hasPhoto && <BillBox initial={initial} />}
        </div>
      )}

      {kind === "EXPENSE" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Money initial={initial} mark={mark} autoNote={autoNote} />
          <label className="block">
            <span className="label">{t("clCategory")}{autoNote("category")}</span>
            <select name="category" className={`input ${mark("category")}`} defaultValue={initial.category ?? "Other"}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{categoryText(t, c)}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">{t("clVendor")}{autoNote("vendor")}</span>
            <input name="vendor" className={`input ${mark("vendor")}`} defaultValue={initial.vendor ?? ""} maxLength={120} />
          </label>
          <label className="block">
            <span className="label">{t("clWhat")}</span>
            <input name="title" className="input" defaultValue={initial.title ?? ""} maxLength={200} />
          </label>
          {hasPhoto && <BillBox initial={initial} />}
        </div>
      )}

      {kind === "PROBLEM" && (
        <label className="block">
          <span className="label">{t("clWhatBroken")}{autoNote("title")}</span>
          <input name="title" className={`input ${mark("title")}`} defaultValue={initial.title ?? ""} maxLength={200} required />
        </label>
      )}

      {kind === "EQUIPMENT" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">{t("clEquipment")}{autoNote("assetId")}</span>
            <select name="assetId" className={`input ${mark("assetId")}`} defaultValue={initial.assetId ?? options.assets[0]?.id}>
              {options.assets.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">{t("clWhichDate")}</span>
            <select name="assetField" className="input" defaultValue={initial.assetField ?? "amcUntil"}>
              <option value="amcUntil">{t("eqAmc")}</option>
              <option value="warrantyUntil">{t("eqWarranty")}</option>
            </select>
          </label>
          <label className="block">
            <span className="label">{t("clDate")}{autoNote("assetDate")}</span>
            <input name="assetDate" type="date" className={`input ${mark("assetDate")}`} defaultValue={initial.assetDate ?? ""} required />
          </label>
        </div>
      )}

      {kind && kind !== "PROBLEM" && (
        <label className="block">
          <span className="label">{t("clNote")}</span>
          <input name="note" className="input" maxLength={300} />
        </label>
      )}
      {initial.billDate && <input type="hidden" name="billDate" value={initial.billDate} />}
    </div>
  );
}

function Money({ initial, mark, autoNote }: { initial: CareInitial; mark: (f: string) => string; autoNote: (f: string) => React.ReactNode }) {
  const t = useT();
  return (
    <label className="block">
      <span className="label">{t("clPaid")}{autoNote("amount")}</span>
      <input name="amount" inputMode="numeric" className={`input ${mark("amount")}`} defaultValue={initial.amount ?? ""} />
    </label>
  );
}

function BillBox({ initial }: { initial: CareInitial }) {
  const t = useT();
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" name="isBill" className="h-5 w-5" defaultChecked={!!initial.isBill} />
      {t("clIsBill")}
    </label>
  );
}

type ScanReply = { scanned: boolean; guess?: CareGuess; read?: { vendor: string | null; date: string | null; what: string | null; amount: number | null; nextDate: string | null }; category?: string; error?: string };

/** What Neravu read, as form values, and which of them it filled in. */
function fromGuess(r: ScanReply): { initial: CareInitial; auto: string[] } {
  const g = r.guess;
  const read = r.read;
  if (!g) return { initial: { vendor: read?.vendor, amount: read?.amount, billDate: read?.date, title: read?.what }, auto: [] };
  const auto = ["kind"];
  const i: CareInitial = { kind: g.kind, vendor: read?.vendor ?? null, billDate: read?.date ?? null };
  if (read?.vendor) auto.push("vendor");
  if (g.kind === "SERVICE") {
    Object.assign(i, { jobId: g.jobId, amount: g.amount, isBill: g.isBill, nextDate: g.nextDate });
    auto.push("jobId", ...(g.amount ? ["amount"] : []), ...(g.nextDate ? ["nextDate"] : []));
  } else if (g.kind === "HOUSEKEEPING") {
    i.checklistId = g.checklistId;
    auto.push("checklistId");
  } else if (g.kind === "EQUIPMENT") {
    Object.assign(i, { assetId: g.assetId, assetField: g.field, assetDate: g.date });
    auto.push("assetId", "assetDate");
  } else if (g.kind === "PROBLEM") {
    i.title = g.title;
    if (g.title) auto.push("title");
  } else if (g.kind === "EXPENSE") {
    Object.assign(i, { amount: g.amount, isBill: g.isBill, category: r.category ?? null, title: read?.what ?? null });
    auto.push(...(g.amount ? ["amount"] : []), ...(r.category ? ["category"] : []));
  }
  return { initial: i, auto };
}

/**
 * "Add photo" on the Maintenance page: take or pick a photo, Neravu reads it like a WhatsApp photo, and
 * the person confirms or changes what it is before saving. Works without a photo too.
 */
export function AddCarePhoto({ options, onSaved }: { options: CareOptions; onSaved?: () => void }) {
  const t = useT();
  const router = useRouter();
  const [stage, setStage] = useState<"idle" | "reading" | "form">("idle");
  const [photo, setPhoto] = useState<{ base64: string; mediaType: string } | null>(null);
  const [form, setForm] = useState<{ initial: CareInitial; auto: string[]; key: number }>({ initial: {}, auto: [], key: 0 });
  const [note, setNote] = useState<string | null>(null);
  const [state, dispatch, pending] = useActionState(addCareEntry as FormAction, undefined as FormState);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.ok) {
      setStage("idle");
      setPhoto(null);
      router.refresh();
      onSaved?.();
    }
  }, [state, router, onSaved]);

  async function pick(file: File) {
    setNote(null);
    setStage("reading");
    const img = await shrinkImage(file).catch(() => null);
    if (!img) {
      setNote(t("clErrPhoto"));
      setStage("idle");
      return;
    }
    setPhoto(img);
    let reply: ScanReply = { scanned: false };
    try {
      const res = await fetch("/api/care/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image: img.base64, mediaType: img.mediaType }) });
      reply = res.ok ? await res.json() : { scanned: false };
    } catch {
      /* fill in by hand */
    }
    const g = fromGuess(reply);
    if (!reply.scanned) setNote(t("clNotRead"));
    setForm({ ...g, key: Date.now() });
    setStage("form");
  }

  return (
    <div className="rounded-2xl border border-line bg-white p-4" data-testid="add-care">
      {stage !== "form" && (
        <DropZone kind="box">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button type="button" className="btn-primary" onClick={() => fileRef.current?.click()} disabled={stage === "reading"}>
            {stage === "reading" ? t("clReading") : t("clAddPhoto")}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setPhoto(null);
              setNote(null);
              setForm({ initial: {}, auto: [], key: Date.now() });
              setStage("form");
            }}
          >
            {t("clNoPhoto")}
          </button>
          <span className="text-sm text-muted">{t("clAddHint")}</span>
          {state?.ok && <span role="status" className="text-sm font-semibold text-brand-700">{state.ok}</span>}
        </div>
        </DropZone>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="care-file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void pick(f);
        }}
      />
      {stage === "form" && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            startTransition(() => dispatch(fd));
          }}
        >
          <div className="flex items-start gap-3">
            {photo && <img src={`data:${photo.mediaType};base64,${photo.base64}`} alt="" className="h-20 w-20 shrink-0 rounded-lg border border-line object-cover" />}
            <p className="text-sm text-muted">{note ?? (form.auto.length ? t("clReadHint") : t("clPickHint"))}</p>
          </div>
          {photo && <input type="hidden" name="photo" value={photo.base64} />}
          <CareFields key={form.key} options={options} initial={form.initial} auto={form.auto} hasPhoto={!!photo} />
          {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary" disabled={pending}>{t("save")}</button>
            <button type="button" className="btn-secondary" onClick={() => setStage("idle")}>{t("cancel")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

/** "Add bill" on an entry saved without one. */
export function AddBillButton({ entryId }: { entryId: string }) {
  const t = useT();
  const router = useRouter();
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className={dropButtonClass} disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? t("clReading") : t("clAddBill")}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          const img = await shrinkImage(f).catch(() => null);
          const r = img ? await addBillToEntry(entryId, img.base64) : { error: t("clErrPhoto") };
          setBusy(false);
          setMsg(r.error ?? r.ok ?? null);
          router.refresh();
        }}
      />
      {msg && <span className="text-xs text-muted">{msg}</span>}
    </span>
  );
}
