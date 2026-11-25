"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";
import { Sheet } from "@/components/sheet";
import { WaNote } from "@/components/wa-note";
import { PhotoThumb } from "@/components/photo-lightbox";
import {
  addStayTenants,
  matchRegisterFile,
  undoStayBatch,
  type AddResult,
  type RegisterResult,
} from "@/app/actions/onboard";
import { rejectJoin } from "@/app/actions/join";
import { batchTotals, type StayFlagKey } from "@/lib/stay-review";

export type OnboardClaim = {
  id: string;
  name: string;
  phone: string;
  room: string;
  bed: string;
  property: string;
  rent: number;
  deposit: number;
  since: string;
  idLine: string;
  leave: string | null;
  hasPhoto: boolean;
  flags: { key: StayFlagKey; params?: Record<string, string | number> }[];
};

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
type Fixes = Record<string, { rent: number; deposit: number }>;
type Pending = {
  ids: string[];
  method: "ROW" | "BULK" | "EXCEL";
  fixes: Fixes;
};

/** Checking current tenants against the manager's register: one by one, in bulk (cards with no flag), or by an Excel register. */
export function OnboardPanel({ claims }: { claims: OnboardClaim[] }) {
  const t = useT();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [fixing, setFixing] = useState<string | null>(null);
  const [fix, setFix] = useState<{ rent: string; deposit: string }>({
    rent: "",
    deposit: "",
  });
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [result, setResult] = useState<AddResult | null>(null);
  const [undone, setUndone] = useState<{ undone: number; kept: number } | null>(
    null,
  );
  const [reg, setReg] = useState<RegisterResult | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const byId = new Map(claims.map((c) => [c.id, c]));
  const clean = claims.filter((c) => c.flags.length === 0);
  const flagged = claims.filter((c) => c.flags.length > 0);
  const flagText = (f: OnboardClaim["flags"][number]) => {
    const p = f.params ?? {};
    switch (f.key) {
      case "dupId":
        return t("obFlagDupId");
      case "dupPhone":
        return t("obFlagDupPhone");
      case "rentDiffers":
        return t("obFlagRent", {
          rent: inr(Number(p.rent)),
          listed: inr(Number(p.listed)),
        });
      case "depositOdd":
        return t("obFlagDeposit", {
          deposit: inr(Number(p.deposit)),
          rent: inr(Number(p.rent)),
        });
      case "sinceBad":
        return t("obFlagSince");
      case "idUnread":
        return t("obFlagId");
    }
  };
  const skipText = (r: string) =>
    ({
      flagged: t("obSkipFlagged"),
      gone: t("obSkipGone"),
      bedTaken: t("obSkipBed"),
      noGender: t("obSkipGender"),
      badFigures: t("obSkipFigures"),
    })[r] ?? r;
  const regError = (e: string) =>
    ({
      noFile: t("obRegErrNoFile"),
      notExcel: t("obRegErrNotExcel"),
      noHeader: t("obRegErrNoHeader"),
      noRent: t("obRegErrNoRent"),
      empty: t("obRegErrEmpty"),
      unreadable: t("obRegErrUnreadable"),
      tooBig: t("obRegErrTooBig"),
      none: t("obRegErrNone"),
    })[e] ?? e;

  const totalsOf = (p: Pending) =>
    batchTotals(
      p.ids.map((id) => ({
        rent: p.fixes[id]?.rent ?? byId.get(id)?.rent ?? 0,
        deposit: p.fixes[id]?.deposit ?? byId.get(id)?.deposit ?? 0,
      })),
    );
  const run = (p: Pending) =>
    start(async () => {
      const r = await addStayTenants(p.ids, p.method, p.fixes);
      setConfirm(null);
      setResult(r);
      setUndone(null);
      setPicked(new Set());
      setFixing(null);
      setReg(null);
      router.refresh();
    });
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const matchList = reg && reg.ok ? reg.matches : [];
  const matched = matchList.filter((m) => m.status === "MATCH");
  const differ = matchList.filter((m) => m.status === "DIFF");
  const missing = matchList.filter((m) => m.status === "MISSING");

  return (
    <div className="space-y-4" data-testid="onboard-panel">
      {result && result.ok && (
        <div
          className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900"
          data-testid="onboard-result"
        >
          <p className="font-bold">
            ✓ {t("obDone", { n: result.added, rent: inr(result.totals.rent) })}
          </p>
          {result.skipped.map((s, i) => (
            <p key={i} className="text-marigold-700">
              {s.name}: {skipText(s.reason)}
            </p>
          ))}
          {result.added > 0 && !undone && (
            <button
              type="button"
              className="btn-secondary btn-sm mt-2"
              disabled={busy}
              data-testid="onboard-undo"
              onClick={() =>
                start(async () => {
                  setUndone(await undoStayBatch(result.batchId));
                  router.refresh();
                })
              }
            >
              {t("obUndo")}
            </button>
          )}
          {undone && (
            <p className="mt-1 font-semibold">
              {t("obUndone", { n: undone.undone })}{" "}
              {undone.kept > 0 && t("obKept", { n: undone.kept })}
            </p>
          )}
        </div>
      )}

      {/* Method 2: the register as an Excel file. */}
      <section className="card space-y-3 p-4" data-testid="onboard-register">
        <h2 className="font-bold text-brand-900">{t("obRegTitle")}</h2>
        <p className="text-sm text-muted">{t("obRegSub")}</p>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => setReg(await matchRegisterFile(fd)));
          }}
        >
          <input
            ref={file}
            type="file"
            name="register"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="block w-full min-w-0 max-w-full text-sm"
            data-testid="register-file"
          />
          <button
            type="submit"
            className="btn-primary btn-sm"
            disabled={busy}
            data-testid="register-run"
          >
            {t("obRegRun")}
          </button>
        </form>
        {reg && !reg.ok && (
          <p
            className="text-sm font-semibold text-red-700"
            data-testid="register-error"
          >
            {regError(reg.error)}
          </p>
        )}
        {reg && reg.ok && (
          <div className="space-y-3" data-testid="register-result">
            <p className="text-sm font-bold text-brand-900">
              {t("obRegSummary", {
                match: matched.length,
                diff: differ.length,
                missing: missing.length,
              })}
            </p>
            {matched.length > 0 && (
              <button
                type="button"
                className="btn-primary w-full justify-center"
                disabled={busy}
                data-testid="register-add-match"
                onClick={() =>
                  setConfirm({
                    ids: matched.map((m) => m.id),
                    method: "EXCEL",
                    fixes: {},
                  })
                }
              >
                {t("obRegAddMatch", { n: matched.length })}
              </button>
            )}
            {differ.map((m) => {
              const c = byId.get(m.id);
              if (m.status !== "DIFF" || !c) return null;
              const canUse = m.reg.rent !== null && !m.diffs.includes("name");
              return (
                <div
                  key={m.id}
                  className="rounded-lg bg-marigold-100 p-3 text-sm text-marigold-700"
                  data-testid="register-diff"
                >
                  <p className="font-bold text-brand-900">
                    {c.name} · {c.room}/{c.bed}
                  </p>
                  <p>
                    {t("obRegDiff", {
                      rent: m.reg.rent === null ? "?" : inr(m.reg.rent),
                      deposit:
                        m.reg.deposit === null ? "?" : inr(m.reg.deposit),
                    })}
                  </p>
                  <p>
                    {inr(c.rent)} / {inr(c.deposit)}
                  </p>
                  {m.diffs.includes("name") && <p>{t("obRegDiffName")}</p>}
                  {canUse && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm mt-2"
                      disabled={busy}
                      onClick={() =>
                        setConfirm({
                          ids: [m.id],
                          method: "ROW",
                          fixes: {
                            [m.id]: {
                              rent: m.reg.rent!,
                              deposit: m.reg.deposit ?? c.deposit,
                            },
                          },
                        })
                      }
                    >
                      {t("obRegUse")}
                    </button>
                  )}
                </div>
              );
            })}
            {missing.length > 0 && (
              <p className="text-sm text-marigold-700">
                {t("obRegMissing")}:{" "}
                {missing
                  .map((m) => byId.get(m.id)?.name)
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
            {reg.notClaimed.length > 0 && (
              <div
                className="text-sm text-muted"
                data-testid="register-notclaimed"
              >
                <p className="font-semibold">
                  {t("obRegNotClaimed", { n: reg.notClaimed.length })}
                </p>
                <p>
                  {reg.notClaimed
                    .slice(0, 30)
                    .map(
                      (r) =>
                        `${r.name || "?"} (${r.room}${r.bed ? "/" + r.bed : ""})`,
                    )
                    .join(", ")}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Method 1: the waiting cards. */}
      <section className="space-y-3" data-testid="onboard-waiting">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-brand-900">
            {t("obWaiting", { n: claims.length })}
          </h2>
          {clean.length > 0 && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              data-testid="select-clean"
              onClick={() => setPicked(new Set(clean.map((c) => c.id)))}
            >
              {t("obSelectClean", { n: clean.length })}
            </button>
          )}
        </div>
        {clean.length > 0 && (
          <div className="space-y-3" data-testid="onboard-clean">
            <h3 className="text-sm font-bold text-brand-900">
              {t("obReady", { n: clean.length })}
            </h3>
            {clean.map((c) => (
              <div
                key={c.id}
                className={`card space-y-2 p-4 ${c.flags.length ? "w-[86%] max-w-sm shrink-0 snap-center" : ""}`}
                data-testid="onboard-card"
              >
                <div className="flex items-start gap-3">
                  {c.flags.length === 0 && (
                    <input
                      type="checkbox"
                      className="mt-1 h-6 w-6 shrink-0"
                      checked={picked.has(c.id)}
                      onChange={() => toggle(c.id)}
                      aria-label={c.name}
                      data-testid="onboard-check"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold text-brand-900">
                      {c.name}{" "}
                      <span className="font-normal text-muted">
                        · {c.room}/{c.bed}
                      </span>
                    </p>
                    <p className="text-sm text-muted">
                      <a href={`tel:${c.phone}`}>{c.phone}</a> · {c.property} ·{" "}
                      {t("obCardSince", { date: c.since })}
                    </p>
                    <p className="mt-1 text-base font-bold text-brand-900">
                      {inr(c.rent)}{" "}
                      <span className="font-normal text-muted">+</span>{" "}
                      {inr(c.deposit)}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-sm">
                      {c.hasPhoto && (
                        <PhotoThumb
                          src={`/tenants/joining/${c.id}/id-photo`}
                          alt={t("obSeeId")}
                          className="h-10 w-14"
                        />
                      )}
                      <span className="text-muted">{c.idLine}</span>
                    </div>
                  </div>
                </div>
                {c.leave && (
                  <p
                    className="rounded-lg bg-canvas px-3 py-1.5 text-sm font-semibold text-brand-900"
                    data-testid="onboard-leave"
                  >
                    {t("obLeave", { date: c.leave })}
                  </p>
                )}
                {c.flags.map((f) => (
                  <p
                    key={f.key}
                    className="rounded-lg bg-marigold-100 px-3 py-1.5 text-sm font-semibold text-marigold-700"
                    data-testid="onboard-flag"
                  >
                    ⚠ {flagText(f)}
                  </p>
                ))}
                {fixing === c.id ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-sm">
                      {t("joinRentLabel")}
                      <input
                        className="input w-28"
                        inputMode="numeric"
                        value={fix.rent}
                        onChange={(e) =>
                          setFix({ ...fix, rent: e.target.value })
                        }
                        data-testid="fix-rent"
                      />
                    </label>
                    <label className="text-sm">
                      {t("joinDepositLabel")}
                      <input
                        className="input w-28"
                        inputMode="numeric"
                        value={fix.deposit}
                        onChange={(e) =>
                          setFix({ ...fix, deposit: e.target.value })
                        }
                        data-testid="fix-deposit"
                      />
                    </label>
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      disabled={busy}
                      data-testid="fix-save"
                      onClick={() =>
                        setConfirm({
                          ids: [c.id],
                          method: "ROW",
                          fixes: {
                            [c.id]: {
                              rent: Number(fix.rent.replace(/\D/g, "")),
                              deposit: Number(fix.deposit.replace(/\D/g, "")),
                            },
                          },
                        })
                      }
                    >
                      {t("obCardSave")}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      disabled={busy}
                      data-testid="card-add"
                      onClick={() =>
                        setConfirm({ ids: [c.id], method: "ROW", fixes: {} })
                      }
                    >
                      {t("obCardAdd")}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setFixing(c.id);
                        setFix({
                          rent: String(c.rent),
                          deposit: String(c.deposit),
                        });
                      }}
                    >
                      {t("obCardFix")}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm text-red-700"
                      disabled={busy}
                      onClick={() => {
                        if (confirmReject(t("obRejectAsk")))
                          start(async () => {
                            await rejectJoin(c.id);
                            router.refresh();
                          });
                      }}
                    >
                      {t("obCardReject")}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {flagged.length > 0 && (
          <div className="space-y-2" data-testid="onboard-flagged">
            <h3 className="text-sm font-bold text-brand-900">
              {t("obLook", { n: flagged.length })}{" "}
              <span className="font-normal text-muted">· {t("obSwipe")}</span>
            </h3>
            <div
              className="-mx-4 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-4 pb-2"
              data-testid="onboard-swipe"
            >
              {flagged.map((c) => (
                <div
                  key={c.id}
                  className={`card space-y-2 p-4 ${c.flags.length ? "w-[86%] max-w-sm shrink-0 snap-center" : ""}`}
                  data-testid="onboard-card"
                >
                  <div className="flex items-start gap-3">
                    {c.flags.length === 0 && (
                      <input
                        type="checkbox"
                        className="mt-1 h-6 w-6 shrink-0"
                        checked={picked.has(c.id)}
                        onChange={() => toggle(c.id)}
                        aria-label={c.name}
                        data-testid="onboard-check"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-brand-900">
                        {c.name}{" "}
                        <span className="font-normal text-muted">
                          · {c.room}/{c.bed}
                        </span>
                      </p>
                      <p className="text-sm text-muted">
                        <a href={`tel:${c.phone}`}>{c.phone}</a> · {c.property}{" "}
                        · {t("obCardSince", { date: c.since })}
                      </p>
                      <p className="mt-1 text-base font-bold text-brand-900">
                        {inr(c.rent)}{" "}
                        <span className="font-normal text-muted">+</span>{" "}
                        {inr(c.deposit)}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-sm">
                        {c.hasPhoto && (
                          <PhotoThumb
                            src={`/tenants/joining/${c.id}/id-photo`}
                            alt={t("obSeeId")}
                            className="h-10 w-14"
                          />
                        )}
                        <span className="text-muted">{c.idLine}</span>
                      </div>
                    </div>
                  </div>
                  {c.leave && (
                    <p
                      className="rounded-lg bg-canvas px-3 py-1.5 text-sm font-semibold text-brand-900"
                      data-testid="onboard-leave"
                    >
                      {t("obLeave", { date: c.leave })}
                    </p>
                  )}
                  {c.flags.map((f) => (
                    <p
                      key={f.key}
                      className="rounded-lg bg-marigold-100 px-3 py-1.5 text-sm font-semibold text-marigold-700"
                      data-testid="onboard-flag"
                    >
                      ⚠ {flagText(f)}
                    </p>
                  ))}
                  {fixing === c.id ? (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="text-sm">
                        {t("joinRentLabel")}
                        <input
                          className="input w-28"
                          inputMode="numeric"
                          value={fix.rent}
                          onChange={(e) =>
                            setFix({ ...fix, rent: e.target.value })
                          }
                          data-testid="fix-rent"
                        />
                      </label>
                      <label className="text-sm">
                        {t("joinDepositLabel")}
                        <input
                          className="input w-28"
                          inputMode="numeric"
                          value={fix.deposit}
                          onChange={(e) =>
                            setFix({ ...fix, deposit: e.target.value })
                          }
                          data-testid="fix-deposit"
                        />
                      </label>
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        disabled={busy}
                        data-testid="fix-save"
                        onClick={() =>
                          setConfirm({
                            ids: [c.id],
                            method: "ROW",
                            fixes: {
                              [c.id]: {
                                rent: Number(fix.rent.replace(/\D/g, "")),
                                deposit: Number(fix.deposit.replace(/\D/g, "")),
                              },
                            },
                          })
                        }
                      >
                        {t("obCardSave")}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        disabled={busy}
                        data-testid="card-add"
                        onClick={() =>
                          setConfirm({ ids: [c.id], method: "ROW", fixes: {} })
                        }
                      >
                        {t("obCardAdd")}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => {
                          setFixing(c.id);
                          setFix({
                            rent: String(c.rent),
                            deposit: String(c.deposit),
                          });
                        }}
                      >
                        {t("obCardFix")}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm text-red-700"
                        disabled={busy}
                        onClick={() => {
                          if (confirmReject(t("obRejectAsk")))
                            start(async () => {
                              await rejectJoin(c.id);
                              router.refresh();
                            });
                        }}
                      >
                        {t("obCardReject")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {picked.size > 0 && (
        <div className="sticky bottom-3 z-20">
          <button
            type="button"
            className="btn-primary w-full justify-center shadow-lg"
            disabled={busy}
            data-testid="add-selected"
            onClick={() =>
              setConfirm({ ids: [...picked], method: "BULK", fixes: {} })
            }
          >
            {t("obAddSelected", { n: picked.size })}
          </button>
        </div>
      )}

      <Sheet
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm ? t("obConfirmTitle", { n: confirm.ids.length }) : ""}
      >
        {confirm &&
          (() => {
            const tot = totalsOf(confirm);
            return (
              <div className="space-y-3" data-testid="onboard-confirm">
                <p
                  className="text-base font-bold text-brand-900"
                  data-testid="confirm-totals"
                >
                  {t("obConfirmTotals", {
                    n: tot.count,
                    rent: inr(tot.rent),
                    deposit: inr(tot.deposit),
                  })}
                </p>
                <p className="text-sm font-semibold text-brand-900">
                  {t("obConfirmAsk")}
                </p>
                <WaNote testid="onboard-wa-note">{t("obWaNote")}</WaNote>
                <button
                  type="button"
                  className="btn-primary w-full justify-center"
                  disabled={busy}
                  data-testid="confirm-yes"
                  onClick={() => run(confirm)}
                >
                  {t("obConfirmYes")}
                </button>
              </div>
            );
          })()}
      </Sheet>
    </div>
  );
}

function confirmReject(msg: string) {
  return typeof window === "undefined" ? false : window.confirm(msg);
}
