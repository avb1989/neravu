"use client";

import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";

export type FreeBed = { id: string; room: string; label: string };

/**
 * On the Join page: someone who is new picks "I want to join"; someone who already lives here picks "I already live here" and says which bed, since when,
 * and the rent and deposit they pay. They are asked for the figures first, and told plainly that the manager will check them against the PG's register.
 */
export function ExistingStay({ beds, today }: { beds: FreeBed[]; today: string }) {
  const t = useT();
  const [kind, setKind] = useState<"new" | "existing">("new");
  const rooms = useMemo(() => [...new Set(beds.map((b) => b.room))], [beds]);
  const [room, setRoom] = useState("");
  const inRoom = beds.filter((b) => b.room === room);
  const btn = (on: boolean) => `min-h-12 rounded-xl border-2 px-3 text-base font-semibold ${on ? "border-brand-600 bg-brand-50 text-brand-900" : "border-line bg-white text-brand-900"}`;
  return (
    <div className="space-y-4" data-testid="join-kind">
      <input type="hidden" name="kind" value={kind} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn(kind === "new")} aria-pressed={kind === "new"} onClick={() => setKind("new")} data-testid="kind-new">{t("joinKindNew")}</button>
        <button type="button" className={btn(kind === "existing")} aria-pressed={kind === "existing"} onClick={() => setKind("existing")} data-testid="kind-existing">{t("joinKindExisting")}</button>
      </div>
      {kind === "existing" && (
        <div className="space-y-3 rounded-xl bg-canvas p-3" data-testid="existing-fields">
          <p className="text-sm font-semibold text-brand-900">{t("joinExistingIntro")}</p>
          {beds.length === 0 ? (
            <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">{t("joinNoFreeBeds")}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">{t("joinRoomLabel")}</span>
                <select className="input" value={room} onChange={(e) => setRoom(e.target.value)} required data-testid="stay-room">
                  <option value="">{t("joinPickRoom")}</option>
                  {rooms.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">{t("joinBedLabel")}</span>
                <select className="input" name="bedId" required disabled={!room} data-testid="stay-bed" defaultValue="">
                  <option value="">{t("joinPickBed")}</option>
                  {inRoom.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <label className="block">
            <span className="label">{t("joinSinceLabel")}</span>
            <input className="input" type="date" name="moveInDate" max={today} required data-testid="stay-since" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="label">{t("joinRentLabel")}</span>
              <input className="input" name="claimedRent" inputMode="numeric" required data-testid="stay-rent" autoComplete="off" />
            </label>
            <label className="block">
              <span className="label">{t("joinDepositLabel")}</span>
              <input className="input" name="claimedDeposit" inputMode="numeric" data-testid="stay-deposit" autoComplete="off" />
            </label>
          </div>
          <p className="text-sm font-medium text-marigold-700" data-testid="stay-verify-note">{t("joinVerifyNote")}</p>
        </div>
      )}
    </div>
  );
}
