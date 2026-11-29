"use client";

import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { SheetButton } from "@/components/sheet";
import { bedLayout } from "@/lib/bed-layout";

export type StayBed = { id: string; label: string; state: "free" | "taken" };
/** `advance` (the deposit) and `refundable` (the refund expected) are the room's own, else the PG's; null when the PG has not set them. */
export type StayRoom = { number: string; rent: number; advance: number | null; refundable: number | null; beds: StayBed[] };

/**
 * On the link for people who already live here: which bed, since when, and the rent and deposit they pay. The bed is chosen in a drawing of the room seen
 * from above, with the door at the bottom, so a person who stands at the door and looks in sees the same picture. A bed someone is already recorded in, or
 * has already chosen, is shown as taken. They are asked for the figures first, and told plainly that the manager checks them against the PG's register.
 */
export function ExistingStay({
  rooms,
  today,
  pgName,
}: {
  rooms: StayRoom[];
  today: string;
  pgName: string;
}) {
  const t = useT();
  const [room, setRoom] = useState("");
  const [bedId, setBedId] = useState("");
  const current = rooms.find((r) => r.number === room);
  const spots = useMemo(
    () => (current ? bedLayout(current.beds.map((b) => b.label)) : []),
    [current],
  );
  const rowCount = spots.length ? Math.max(...spots.map((s) => s.row)) + 1 : 0;
  const chosen = current?.beds.find((b) => b.id === bedId);
  // A figure the PG has set is locked; one it has not set is typed by the person.
  const [rentTyped, setRentTyped] = useState("");
  const [advanceTyped, setAdvanceTyped] = useState("");
  const [refundTyped, setRefundTyped] = useState("");
  const rentFixed = !!current && current.rent > 0;
  const advanceFixed = current?.advance != null;
  const refundFixed = current?.refundable != null;
  const pair = current && current.beds.length <= 2;
  return (
    <div
      className="space-y-3 rounded-xl bg-canvas p-3"
      data-testid="existing-fields"
    >
      <p className="text-sm font-semibold text-brand-900">
        {t("joinExistingIntro")}
      </p>
      {rooms.length === 0 ? (
        <p className="rounded-lg bg-marigold-100 px-3 py-2 text-sm text-marigold-700">
          {t("joinNoFreeBeds")}
        </p>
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
                <option key={r.number} value={r.number}>
                  {r.number}
                </option>
              ))}
            </select>
          </label>
          <input type="hidden" name="bedId" value={bedId} />
          {current && (
            <div className="space-y-2" data-testid="room-diagram">
              {pair ? (
                <>
                  <p className="text-sm text-muted">{t("joinBedGuide")}</p>
                  <p className="text-sm font-semibold text-brand-900">
                    {t("joinTapBed")}
                  </p>
                  {/* One room, two beds, seen from above. Both doors are drawn outside the walls so the word Door is never covered. */}
                  <div
                    className="mx-auto grid w-full max-w-xs grid-cols-[3.5rem_1fr] grid-rows-[auto_2.25rem] items-center gap-x-1"
                    data-testid="room-pair"
                  >
                    <div className="flex flex-col items-center text-xs font-bold text-brand-900">
                      <span>{t("joinDoorLabel")}</span>
                      <span aria-hidden className="text-lg leading-none">
                        →
                      </span>
                    </div>
                    <div className="flex min-w-0 justify-center gap-6 rounded-xl border-4 border-brand-900 bg-white px-3 py-6">
                      {[0, 1].map((i) => {
                        const bed = current.beds.slice().sort((x, y) =>
                          x.label.localeCompare(y.label, undefined, {
                            numeric: true,
                          }),
                        )[i];
                        if (!bed)
                          return <span key={i} className="w-16" aria-hidden />;
                        const taken = bed.state === "taken";
                        const on = bed.id === bedId;
                        return (
                          <button
                            key={bed.id}
                            type="button"
                            disabled={taken}
                            onClick={() => setBedId(bed.id)}
                            aria-pressed={on}
                            data-testid={`bed-${bed.label}`}
                            className={`grid h-36 w-16 place-items-center rounded-xl border-2 ${
                              taken
                                ? "cursor-not-allowed border-line bg-canvas text-muted"
                                : on
                                  ? "border-brand-600 bg-brand-600 text-white"
                                  : "border-brand-600 bg-brand-50 text-brand-900"
                            }`}
                          >
                            <span className="text-3xl font-black">
                              {bed.label}
                            </span>
                            <span className="text-xs font-semibold">
                              {taken ? t("joinBedTakenTag") : on ? "✓" : " "}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <span aria-hidden />
                    <div className="flex items-center justify-center gap-1 text-xs font-bold text-brand-900">
                      <span aria-hidden className="text-lg leading-none">
                        ↑
                      </span>
                      <span>{t("joinDoorLabel")}</span>
                    </div>
                  </div>
                  <ul className="space-y-1 text-sm text-brand-900">
                    <li>{t("joinAlong")}</li>
                    <li>{t("joinAcross")}</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">{t("joinBedGuideRows")}</p>
                  <p className="text-sm font-semibold text-brand-900">
                    {t("joinTapBed")}
                  </p>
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
                              const spot = spots.find(
                                (s) => s.row === row && s.col === col,
                              );
                              const bed = spot
                                ? current.beds.find(
                                    (b) => b.label === spot.label,
                                  )
                                : undefined;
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
                                    taken
                                      ? "cursor-not-allowed border-line bg-canvas text-muted"
                                      : on
                                        ? "border-brand-600 bg-brand-600 text-white"
                                        : "border-brand-600 bg-brand-50 text-brand-900"
                                  }`}
                                >
                                  <span className="text-2xl font-black">
                                    {bed.label}
                                  </span>
                                  <span className="text-xs font-semibold">
                                    {taken
                                      ? t("joinBedTakenTag")
                                      : on
                                        ? "✓"
                                        : " "}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                    {/* The doorway, with an arrow for the way in. */}
                    <div className="flex items-center justify-center gap-2 rounded-b-xl bg-brand-900 py-1.5 text-sm font-bold text-white">
                      <span aria-hidden>↑</span> {t("joinDoorLabel")} ·{" "}
                      {t("joinWalkIn")}
                    </div>
                  </div>
                </>
              )}
              {chosen && (
                <p
                  className="text-sm font-semibold text-brand-700"
                  data-testid="bed-chosen"
                >
                  {t("joinYouChose", { bed: chosen.label })}
                </p>
              )}
            </div>
          )}
        </>
      )}
      <label className="block">
        <span className="label">{t("joinSinceLabel")}</span>
        <input
          className="input"
          type="date"
          name="moveInDate"
          max={today}
          required
          data-testid="stay-since"
        />
      </label>
      {/* The rent and the deposit: filled in from the PG's register and locked when the PG has set them; typed by the person when it has not. */}
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">{t("joinRentLabel")}</span>
          <input
            className={`input ${rentFixed ? "bg-canvas font-semibold" : ""}`}
            name="claimedRent"
            inputMode="numeric"
            required
            readOnly={rentFixed}
            value={rentFixed ? String(current!.rent) : rentTyped}
            onChange={(e) => setRentTyped(e.target.value)}
            placeholder={current ? "" : t("joinFixedPick")}
            data-testid="stay-rent"
            data-locked={rentFixed ? "1" : "0"}
            autoComplete="off"
          />
        </label>
        <label className="block">
          <span className="label">{t("joinDepositLabel")}</span>
          <input
            className={`input ${advanceFixed ? "bg-canvas font-semibold" : ""}`}
            name="advance"
            inputMode="numeric"
            readOnly={advanceFixed}
            value={advanceFixed ? String(current!.advance) : advanceTyped}
            onChange={(e) => setAdvanceTyped(e.target.value)}
            data-testid="stay-deposit"
            data-locked={advanceFixed ? "1" : "0"}
            autoComplete="off"
          />
        </label>
        <label className="col-span-2 block">
          <span className="label">{t("joinRefundLabel")}</span>
          <input
            className={`input ${refundFixed ? "bg-canvas font-semibold" : ""}`}
            name="refundable"
            inputMode="numeric"
            readOnly={refundFixed}
            value={refundFixed ? String(current!.refundable) : refundTyped}
            onChange={(e) => setRefundTyped(e.target.value)}
            data-testid="stay-refund"
            data-locked={refundFixed ? "1" : "0"}
            autoComplete="off"
          />
        </label>
      </div>
      <p className="-mt-2 text-xs text-muted" data-testid="stay-fixed-note">
        {rentFixed || advanceFixed || refundFixed ? t("joinFixedNote") : t("joinEditNote")}
      </p>
      <p
        className="text-sm font-medium text-marigold-700"
        data-testid="stay-verify-note"
      >
        {t("joinVerifyNote")}
      </p>
      {/* What the My PG link is, told before they send the form. */}
      <SheetButton
        label={t("joinMypgLink")}
        title={t("joinMypgTitle")}
        className="tap text-sm font-semibold text-brand-700 underline"
        testid="mypg-what"
      >
        <div className="space-y-2 text-sm text-brand-900">
          <p>{t("msWhatIs", { pg: pgName })}</p>
          <p className="text-muted">{t("msWhatIsKeep")}</p>
        </div>
      </SheetButton>
    </div>
  );
}
