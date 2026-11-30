"use client";

import { useRef, useState } from "react";
import { BillForm } from "@/components/bill-form";
import { readBillPhoto, saveBillFromDoc, type BillScan } from "@/app/actions/bills";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";
import { rupees } from "@/lib/format";

const SHRINK_ABOVE = 1_500_000;
const LIMIT = 3_800_000;

type Props = { properties: { id: string; name: string }[]; categoryLabels: Record<string, string>; today: string };

/**
 * Add a bill from a picture of it. The owner takes a photo (or picks a screenshot or a PDF); it is read the moment it is chosen, and the bill form opens
 * already filled in, with the fields the reader was unsure of shown in yellow. A bill that looks like one already on the list can update that one instead.
 * Nothing is saved until the person presses Save.
 */
export function BillPhotoAdd({ properties, categoryLabels, today }: Props) {
  const t = useT();
  const [status, setStatus] = useState<"idle" | "reading" | "error" | "done">("idle");
  const [error, setError] = useState("");
  const [scan, setScan] = useState<BillScan | null>(null);
  const [matchId, setMatchId] = useState("");
  const [paid, setPaid] = useState(true);
  const [chosen, setChosen] = useState(false);
  const run = useRef(0);
  const formBox = useRef<HTMLDivElement>(null);
  // The person has chosen "update" or "add new": say what happens now, and take them to the form below, where Save does it.
  const choose = (id: string) => {
    setMatchId(id);
    setChosen(true);
    setTimeout(() => {
      formBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      formBox.current?.querySelector<HTMLInputElement>("input[name=name]")?.focus({ preventScroll: true });
    }, 60);
  };

  const pick = async (file: File | undefined) => {
    const mine = ++run.current;
    if (!file) return;
    setStatus("reading");
    setError("");
    setScan(null);
    let f = file;
    try {
      if (f.type.startsWith("image/") && f.size > SHRINK_ABOVE) {
        const { base64 } = await shrinkImage(f, 2400, 0.88);
        f = new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], "bill.jpg", { type: "image/jpeg" });
      }
    } catch {
      /* the server will say if it cannot open it */
    }
    if (f.size > LIMIT) {
      setStatus("error");
      setError(t("pxBig"));
      return;
    }
    const fd = new FormData();
    fd.set("doc", f);
    let r: BillScan;
    try {
      r = await readBillPhoto(fd);
    } catch {
      r = { error: t("netError") };
    }
    if (mine !== run.current) return;
    if (r.error || !r.docId || !r.read) {
      setStatus("error");
      setError(r.error ?? t("wtFailed"));
      return;
    }
    setScan(r);
    setMatchId(r.match?.id ?? "");
    setChosen(false);
    setPaid(true);
    setStatus("done");
  };

  const chooser = (
    <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/50 p-5 text-center hover:bg-brand-50" data-testid="bill-doc-zone">
      <span className="block text-base font-bold text-brand-900">{status === "done" ? t("billReadAnother") : t("billPickDoc")}</span>
      <input type="file" accept="image/*,application/pdf" className="sr-only" data-testid="bill-doc-file" onChange={(e) => { void pick(e.currentTarget.files?.[0]); e.currentTarget.value = ""; }} />
    </label>
  );

  if (status !== "done" || !scan?.read) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{t("billPhotoHint")}</p>
        {chooser}
        {status === "reading" && <p className="rounded-lg bg-canvas px-3 py-2 text-sm font-semibold text-muted" role="status" data-testid="bill-reading">{t("billReading")}</p>}
        {status === "error" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid="bill-read-error">{error}</p>}
      </div>
    );
  }

  const r = scan.read;
  const m = scan.match;
  const keep = !!matchId && !!m;
  const defaults = {
    name: r.title || r.biller || "",
    category: r.category,
    everyMonths: r.every ?? 1,
    amount: r.amount ?? 0,
    nextDue: scan.due ?? today,
    remindDays: keep ? m!.remindDays : 7,
    propertyId: keep ? (m!.propertyId ?? "") : "",
    note: keep ? (m!.note ?? "") : r.reference ? `${t("billRef")}: ${r.reference}` : "",
    periodStart: r.periodStart ?? "",
    periodEnd: r.periodEnd ?? "",
  };
  const highlight = [...r.check, ...(scan.dueGuessed ? ["due"] : [])];
  const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <div className="space-y-3" data-testid="bill-read-result">
      <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700" role="status">✓ {t("billReadOk")}</p>
      {r.periodStart && r.periodEnd && <p className="text-sm font-semibold text-brand-900" data-testid="bill-period">{t("billForPeriod", { from: fmt(r.periodStart), to: fmt(r.periodEnd) })}{r.amount ? ` · ${rupees(r.amount)}` : ""}</p>}
      {highlight.length > 0 && <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm font-semibold text-marigold-700" data-testid="bill-check-note">{t("billCheckThese")}</p>}
      {scan.dueGuessed && <p className="text-xs text-marigold-700">{t("billDueGuess")}</p>}
      {scan.duplicate && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid="bill-dup">{t("billDupWarn", { name: scan.duplicate.name })}</p>}
      {r.notes.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-muted" data-testid="bill-notes">
          {r.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      {m && (
        <div className="rounded-xl border border-line bg-white p-3" data-testid="bill-match">
          <p className="text-sm font-semibold text-brand-900">{t("billSameAs", { name: m.name })}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" aria-pressed={keep} className={`btn-sm ${keep ? "btn-primary" : "btn-secondary"}`} onClick={() => choose(m.id)} data-testid="bill-match-update">{keep && "✓ "}{t("billUpdateThat")}</button>
            <button type="button" aria-pressed={!keep} className={`btn-sm ${!keep ? "btn-primary" : "btn-secondary"}`} onClick={() => choose("")} data-testid="bill-match-new">{!keep && "✓ "}{t("billAddNew")}</button>
          </div>
          {chosen && <p className="mt-2 text-sm font-semibold text-brand-700" role="status" data-testid="bill-match-said">{keep ? t("billUpdatingThat", { name: m.name }) : t("billAddingNew")}</p>}
        </div>
      )}
      {/* Remount when the choice changes, so the fields start from the right bill. */}
      <div ref={formBox} className="scroll-mt-4">
      <BillForm key={`${scan.docId}-${matchId}`} action={saveBillFromDoc.bind(null, scan.docId!)} isNew={false} properties={properties} categoryLabels={categoryLabels} defaults={defaults} highlight={highlight} submitLabel={keep ? t("billUpdateBtn") : undefined}>
        <input type="hidden" name="matchId" value={matchId} />
        {r.paid && (
          <div className="space-y-2 rounded-xl border border-line bg-white p-3" data-testid="bill-paid-box">
            <label className="flex items-start gap-2 text-sm font-semibold text-brand-900">
              <input type="checkbox" name="paid" value="1" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="mt-0.5 h-5 w-5" data-testid="bill-paid" />
              <span>{t("billAlreadyPaid")}</span>
            </label>
            {paid && (
              <label className="block">
                <span className="label">{t("billPaidOnDate")}</span>
                <input className="input" type="date" name="paidOn" defaultValue={r.paidOn ?? today} max={today} />
              </label>
            )}
          </div>
        )}
      </BillForm>
      </div>
      {chooser}
    </div>
  );
}
