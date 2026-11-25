"use client";

import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { bedLayout } from "@/lib/bed-layout";

export type StayBed = { id: string; label: string; state: "free" | "taken" };
export type StayRoom = { number: string; beds: StayBed[] };

/**
 * On the link for people who already live here: which bed, since when, and the rent and deposit they pay. The bed is chosen in a drawing of the room seen
 * from above, with the door at the bottom, so a person who stands at the door and looks in sees the same picture. A bed someone is already recorded in, or
 * has already chosen, is shown as taken. They are asked for the figures first, and told plainly that the manager checks them against the PG's register.
 */
export function ExistingStay({ rooms, today }: { rooms: StayRoom[]; today: string }) {
  const t = useT();
  const [room, setRoom] = useState("");
  const [bedId, setBedId] = useState("");
  const current = rooms.find((r) => r.number === room);
  const spots = useMemo(() => (current ? bedLayout(current.beds.map((b) => b.label)) : []), [current]);
  const rowCount = spots.length ? Math.max(...spots.map((s) => s.row)) + 1 : 0;
  const chosen = current?.beds.find((b) => b.id === bedId);
  return (
    <div className="space-y-3 rounded-xl bg-canvas p-3" data-testid="existing-fields">
      <p className="text-sm font-semibold text-brand-900">{t("joinExistingIntro")}</p>
      {rooms.length === 0 ? (
        <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">{t("joinNoFreeBeds")}</p>
      ) : (
        <>
          <label className="block">
            <span className="label">{t("joinRoomLabel")}</span>
            <select
              className="input"
              value={room}
              onChange={(e) => {
                setRoom(e.target.value);
                setBedId("");
              }}
              required
              data-testid="stay-room"
            >
              <option value="">{t("joinPickRoom")}</option>
              {rooms.map((r) => (
                <option key={r.number} value={r.number}>{r.number}</option>
              ))}
            </select>
          </label>
          <input type="hidden" name="bedId" value={bedId} />
          {current && (
            <div className="space-y-2" data-testid="room-diagram">
              <p className="text-sm text-muted">{t("joinBedGuide")}</p>
              <p className="text-sm font-semibold text-brand-900">{t("joinTapBed")}</p>
              {/* The room from above. The door is at the bottom; the row nearest it is drawn at the bottom too. */}
              <div className="mx-auto max-w-xs">
                <div className="rounded-t-2xl border-2 border-brand-900 bg-white px-3 pt-3 pb-2">
                  <div className="mb-1 flex justify-between text-xs font-semibold text-muted">
                    <span>← {t("joinLeftLabel")}</span>
                    <span>{t("joinRightLabel")} →</span>
                  </div>
                  <div className="flex flex-col-reverse gap-2">
                    {Array.from({ length: rowCount }, (_, row) => (
                      <div key={row} className="grid grid-cols-2 gap-2">
                        {[0, 1].map((col) => {
                          const spot = spots.find((s) => s.row === row && s.col === col);
                          const bed = spot ? current.beds.find((b) => b.label === spot.label) : undefined;
                          if (!bed) return <span key={col} aria-hidden />;
                          const taken = bed.state === "taken";
                          const on = bed.id === bedId;
                          return (
                            <button
                              key={col}
                              type="button"
                              disabled={taken}
                              onClick={() => setBedId(bed.id)}
                              aria-pressed={on}
                              data-testid={`bed-${bed.label}`}
                              className={`grid min-h-20 place-items-center rounded-xl border-2 text-center ${
                                taken ? "cursor-not-allowed border-line bg-canvas text-muted" : on ? "border-brand-600 bg-brand-600 text-white" : "border-brand-600 bg-brand-50 text-brand-900"
                              }`}
                            >
                              <span className="text-2xl font-black">{bed.label}</span>
                              <span className="text-xs font-semibold">{taken ? t("joinBedTakenTag") : on ? "✓" : " "}</span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
                {/* The doorway, with an arrow for the way in. */}
                <div className="flex items-center justify-center gap-2 rounded-b-xl bg-brand-900 py-1.5 text-sm font-bold text-white">
                  <span aria-hidden>↑</span> {t("joinDoorLabel")} · {t("joinWalkIn")}
                </div>
              </div>
              {chosen && <p className="text-sm font-semibold text-brand-700" data-testid="bed-chosen">{t("joinYouChose", { bed: chosen.label })}</p>}
            </div>
          )}
        </>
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
  );
}
