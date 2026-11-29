"use client";

import { useActionState, useEffect, useMemo, useState, startTransition } from "react";
import { createRoomsBulk, readRoomsFile, savePropertyTerms } from "@/app/actions/properties";
import { useI18n } from "@/lib/i18n/client";
import type { MsgKey } from "@/lib/i18n";
import {
  MAX_BULK,
  PRESETS,
  defaultPattern,
  generatePattern,
  parseRoomList,
  toDrafts,
  validateDrafts,
  type DraftIssue,
  type PatternOpts,
  type RoomDraft,
} from "@/lib/room-gen";

const PRESET_KEYS = ["floor100", "ground", "simple", "prefixed", "floorLetter"] as const;
const digitsOnly = (s: string) => Number(s.replace(/\D/g, "") || 0);

/** Parse "10" -> same on every floor, or "10, 10, 8" -> per floor. */
function perFloorFrom(text: string, floors: number): number[] {
  const parts = text.split(/[,\s]+/).filter(Boolean).map((p) => Math.max(0, Math.min(MAX_BULK, digitsOnly(p))));
  if (parts.length > 1) return parts;
  return Array.from({ length: Math.max(1, floors) }, () => parts[0] ?? 0);
}

export function BulkRoomsForm({ propertyId, existing }: { propertyId: string; existing: string[] }) {
  const { t } = useI18n();
  const [state, dispatch, pending] = useActionState(createRoomsBulk.bind(null, propertyId), undefined);
  const [mode, setMode] = useState<"pattern" | "list" | "file">("pattern");
  const [fileRows, setFileRows] = useState<RoomDraft[]>([]);
  const [fileNote, setFileNote] = useState<{ ok?: string; error?: string }>({});
  const [reading, setReading] = useState(false);
  // What the file says about the PG itself: shown to check, saved with the rooms (or on their own, when the rooms are already there).
  const [advance, setAdvance] = useState("");
  const [refundable, setRefundable] = useState("");
  const [area, setArea] = useState("");
  const [termsNote, setTermsNote] = useState<{ ok?: string; error?: string }>({});
  const [beds, setBeds] = useState(2);
  const [rent, setRent] = useState("");
  const [gender, setGender] = useState("");
  const [opts, setOpts] = useState<PatternOpts>(defaultPattern);
  const [floors, setFloors] = useState(3);
  const [perFloorText, setPerFloorText] = useState("10");
  const [list, setList] = useState("");
  const [drafts, setDrafts] = useState<RoomDraft[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [key, setKey] = useState(0);

  const rentNum = digitsOnly(rent);
  const patternOpts = useMemo<PatternOpts>(() => ({ ...opts, perFloor: perFloorFrom(perFloorText, floors) }), [opts, perFloorText, floors]);

  // Rebuild the preview whenever the way of describing the rooms changes.
  useEffect(() => {
    if (mode === "pattern") {
      setDrafts(generatePattern(patternOpts).map((r) => ({ number: r.number, floor: r.floor, sharing: beds, rent: rentNum })));
      setProblems([]);
    } else if (mode === "file") {
      setDrafts(fileRows);
      setProblems([]);
    } else {
      const parsed = parseRoomList(list);
      setDrafts(toDrafts(parsed.rows, { sharing: beds, rent: rentNum }));
      setProblems(parsed.problems);
    }
  }, [mode, patternOpts, list, beds, rentNum, fileRows]);

  useEffect(() => {
    if (state?.ok) {
      setDrafts([]);
      setList("");
      setKey((k) => k + 1);
    }
  }, [state]);

  const { rows, ok } = useMemo(() => validateDrafts(drafts, existing), [drafts, existing]);
  const totalBeds = rows.reduce((s, r) => s + (Number.isInteger(r.sharing) ? r.sharing : 0), 0);
  const setRow = (i: number, patch: Partial<RoomDraft>) => setDrafts((d) => d.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const set = (patch: Partial<PatternOpts>) => setOpts((o) => ({ ...o, ...patch }));
  // The ready-made pattern that is in use right now: the one whose settings all match. Changing a setting by hand (the prefix, say) un-highlights it.
  const activePreset = PRESET_KEYS.find((k) => Object.entries(PRESETS[k]).every(([key, v]) => opts[key as keyof PatternOpts] === v));

  const field = "input";
  return (
    <form
      key={key}
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("rows", JSON.stringify(rows.map(({ issues: _i, ...r }) => r)));
        // The "Who is this room for" choice goes with the rooms (it used to stay on the screen and never reach the server).
        fd.set("gender", gender);
        if (mode === "file") {
          fd.set("advance", advance);
          fd.set("refundable", refundable);
          fd.set("area", area);
        }
        startTransition(() => dispatch(fd));
      }}
    >
      <p className="text-sm text-muted">{t("bulkSub")}</p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">{t("bulkDefaultBeds")}</span>
          <select className={field} value={beds} onChange={(e) => setBeds(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">{t("bulkDefaultRent")}</span>
          <input data-testid="bulk-rent" className={field} inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value.replace(/\D/g, ""))} placeholder="8000" />
        </label>
      </div>
      <label className="block">
        <span className="label">{t("roomGender")}</span>
        <select className={field} name="gender" value={gender} onChange={(e) => setGender(e.target.value)} data-testid="bulk-gender">
          <option value="">{t("roomGenderOpen")}</option>
          <option value="MALE">{t("roomGenderMale")}</option>
          <option value="FEMALE">{t("roomGenderFemale")}</option>
        </select>
      </label>

      <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-line" role="tablist">
        {(["pattern", "list", "file"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${mode === m ? "bg-brand-600 text-white" : "text-muted"}`}>
            {t(m === "pattern" ? "bulkModePattern" : m === "list" ? "bulkModeList" : "bulkModeFile")}
          </button>
        ))}
      </div>

      {mode === "file" ? (
        <div className="space-y-2">
          <label className="block">
            <span className="label">{t("rxPick")}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              className="input"
              data-testid="rooms-file"
              disabled={reading}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setReading(true);
                setFileNote({});
                const body = new FormData();
                body.set("file", f);
                const got = await readRoomsFile(propertyId, body);
                setReading(false);
                if (got.error || !got.rows) {
                  setFileRows([]);
                  setFileNote({ error: got.error });
                  return;
                }
                setFileRows(got.rows);
                if (got.gender) setGender(got.gender);
                setAdvance(got.facts?.advance != null ? String(got.facts.advance) : "");
                setRefundable(got.facts?.refundable != null ? String(got.facts.refundable) : "");
                setArea(got.facts?.area ?? "");
                setTermsNote({});
                setFileNote({ ok: t("rxRead", { n: got.rows.length, file: f.name }) });
              }}
            />
          </label>
          <p className="text-xs text-muted">{t("rxHint")}</p>
          {fileNote.ok && <p role="status" className="text-sm font-semibold text-brand-700" data-testid="rooms-file-ok">{fileNote.ok}</p>}
          {fileRows.length > 0 && (advance || refundable || area) && (
            <div className="space-y-2 rounded-xl bg-canvas p-3" data-testid="file-facts">
              <p className="font-bold text-brand-900">{t("rxFactsTitle")}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">{t("propAdvance")}</span>
                  <input className="input" inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value.replace(/\D/g, ""))} data-testid="file-advance" />
                </label>
                <label className="block">
                  <span className="label">{t("propRefundable")}</span>
                  <input className="input" inputMode="numeric" value={refundable} onChange={(e) => setRefundable(e.target.value.replace(/\D/g, ""))} data-testid="file-refundable" />
                </label>
              </div>
              {area && <p className="text-xs text-muted">{t("rxFactsArea", { area })}</p>}
              <button
                type="button"
                className="btn-secondary btn-sm"
                data-testid="file-facts-save"
                onClick={async () => {
                  const body = new FormData();
                  body.set("advance", advance);
                  body.set("refundable", refundable);
                  body.set("area", area);
                  setTermsNote((await savePropertyTerms(propertyId, undefined, body)) ?? {});
                }}
              >
                {t("rxFactsSave")}
              </button>
              {termsNote.ok && <p role="status" className="text-xs font-semibold text-brand-700">{termsNote.ok}</p>}
              {termsNote.error && <p role="alert" className="text-xs font-semibold text-red-700">{termsNote.error}</p>}
            </div>
          )}
          {fileNote.error && <p role="alert" className="text-sm font-semibold text-red-700">{fileNote.error}</p>}
        </div>
      ) : mode === "pattern" ? (
        <div className="space-y-3">
          <div>
            <p className="label">{t("bulkPresetTitle")}</p>
            <div className="flex flex-wrap gap-2">
              {PRESET_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={activePreset === k}
                  data-testid={`bulk-preset-${k}`}
                  className={`btn-sm ${activePreset === k ? "btn-primary" : "btn-secondary"}`}
                  onClick={() => set({ ...PRESETS[k] })}
                >
                  {activePreset === k && <span aria-hidden>✓ </span>}
                  {t(`bulkP_${k}` as MsgKey)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">{t("bulkFloors")}</span>
              <input className={field} inputMode="numeric" value={floors} onChange={(e) => setFloors(Math.min(60, digitsOnly(e.target.value)))} />
            </label>
            <label className="block">
              <span className="label">{t("bulkPerFloor")}</span>
              <input className={field} value={perFloorText} onChange={(e) => setPerFloorText(e.target.value)} />
            </label>
          </div>
          <p className="-mt-2 text-xs text-muted">{t("bulkPerFloorHint")}</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={opts.firstFloor === 0} onChange={(e) => set({ firstFloor: e.target.checked ? 0 : 1 })} />
            {t("bulkGround")}
          </label>
          {opts.firstFloor === 0 && (
            <label className="block max-w-40">
              <span className="label">{t("bulkGroundLabel")}</span>
              <input className={field} value={opts.groundLabel} maxLength={4} onChange={(e) => set({ groundLabel: e.target.value })} />
            </label>
          )}
          <div className="rounded-xl bg-canvas p-3">
            <p className="text-sm font-medium text-brand-700">{t("bulkMore")}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">{t("bulkPrefix")}</span>
                <input className={field} value={opts.prefix} maxLength={8} onChange={(e) => set({ prefix: e.target.value })} />
              </label>
              <label className="block">
                <span className="label">{t("bulkSuffix")}</span>
                <input className={field} value={opts.suffix} maxLength={8} onChange={(e) => set({ suffix: e.target.value })} />
              </label>
              <label className="block">
                <span className="label">{t("bulkFloorPart")}</span>
                <select className={field} value={opts.floorPart} onChange={(e) => set({ floorPart: e.target.value as PatternOpts["floorPart"] })}>
                  <option value="digit">{t("bulkFloorDigit")}</option>
                  <option value="letter">{t("bulkFloorLetter")}</option>
                  <option value="none">{t("bulkFloorNone")}</option>
                </select>
              </label>
              <label className="block">
                <span className="label">{t("bulkSeparator")}</span>
                <input className={field} value={opts.separator} maxLength={3} onChange={(e) => set({ separator: e.target.value })} />
              </label>
              <label className="block">
                <span className="label">{t("bulkDigits")}</span>
                <select className={field} value={opts.digits} onChange={(e) => set({ digits: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">{t("bulkStartAt")}</span>
                <input className={field} inputMode="numeric" value={opts.start} onChange={(e) => set({ start: digitsOnly(e.target.value) })} />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={opts.continuous} onChange={(e) => set({ continuous: e.target.checked })} />
                {t("bulkContinuous")}
              </label>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-4 w-4" checked={opts.roomLetters} onChange={(e) => set({ roomLetters: e.target.checked })} />
                {t("bulkRoomLetters")}
              </label>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <label className="block">
            <span className="label">{t("bulkListLabel")}</span>
            <textarea className="input font-mono" rows={5} value={list} onChange={(e) => setList(e.target.value)} placeholder={"101-110, 201-210, G1, G2"} />
          </label>
          <p className="mt-1 text-xs text-muted">{t("bulkListHint")}</p>
          {problems.length > 0 && <p role="alert" className="mt-1 text-xs text-red-700">{t("bulkListProblems", { items: problems.slice(0, 5).join(", ") })}</p>}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="rounded-lg bg-canvas px-3 py-4 text-center text-sm text-muted">{t("bulkEmpty")}</p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-brand-900" data-testid="bulk-count">{t("bulkCount", { rooms: rows.length, beds: totalBeds })}</p>
          <div className="max-h-80 overflow-y-auto rounded-xl border border-line">
            <table className="table">
              <thead className="sticky top-0">
                <tr>
                  <th>{t("bulkColRoom")}</th>
                  <th>{t("bulkColFloor")}</th>
                  <th>{t("bulkColBeds")}</th>
                  <th>{t("bulkColRent")}</th>
                  <th>{t("bulkColDeposit")}</th>
                  <th>{t("bulkColRefund")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const bad = r.issues.length > 0;
                  return (
                    <tr key={i} className={bad ? "bg-red-50" : ""} data-bad={bad ? "1" : undefined}>
                      <td className="px-2 py-1 align-top">
                        <input className={`input !py-1 ${bad ? "!border-red-400" : ""}`} aria-label={t("bulkColRoom")} value={r.number} maxLength={30} onChange={(e) => setRow(i, { number: e.target.value })} />
                        {r.issues.map((x: DraftIssue) => (
                          <span key={x} className="block text-xs text-red-700">{t(`bulkIssue_${x}` as MsgKey)}</span>
                        ))}
                      </td>
                      <td className="px-2 py-1 align-top">
                        <input className="input !w-16 !py-1" aria-label={t("bulkColFloor")} value={r.floor ?? ""} maxLength={6} onChange={(e) => setRow(i, { floor: e.target.value || null })} />
                      </td>
                      <td className="px-2 py-1 align-top">
                        <select className="input !w-16 !py-1" aria-label={t("bulkColBeds")} value={r.sharing} onChange={(e) => setRow(i, { sharing: Number(e.target.value) })}>
                          {Array.from({ length: 12 }, (_, n) => n + 1).map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1 align-top">
                        <input className="input !w-24 !py-1" inputMode="numeric" aria-label={t("bulkColRent")} value={r.rent} onChange={(e) => setRow(i, { rent: digitsOnly(e.target.value) })} />
                      </td>
                      <td className="px-2 py-1 align-top">
                        <input className="input !w-24 !py-1" inputMode="numeric" aria-label={t("bulkColDeposit")} value={r.advance ?? ""} placeholder={advance} onChange={(e) => setRow(i, { advance: e.target.value === "" ? null : digitsOnly(e.target.value) })} />
                      </td>
                      <td className="px-2 py-1 align-top">
                        <input className="input !w-24 !py-1" inputMode="numeric" aria-label={t("bulkColRefund")} value={r.refundable ?? ""} placeholder={refundable} onChange={(e) => setRow(i, { refundable: e.target.value === "" ? null : digitsOnly(e.target.value) })} />
                      </td>
                      <td className="px-1 py-1 align-top">
                        <button type="button" className="px-2 text-lg text-muted hover:text-red-700" aria-label={t("removeRow")} onClick={() => setDrafts((d) => d.filter((_, k) => k !== i))}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {rows.length > MAX_BULK && <p role="alert" className="text-sm text-red-700">{t("bulkTooMany")}</p>}
      {state?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && !state.error && <p role="status" className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">{state.ok}</p>}
      {!ok && rows.length > 0 && <p className="text-sm text-red-700">{t("bulkFix")}</p>}
      <button type="submit" className="btn-primary w-full" disabled={pending || !ok}>
        {pending ? t("saving") : t("bulkAddBtn", { n: rows.length })}
      </button>
    </form>
  );
}
