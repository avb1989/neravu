"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n/client";
import { roomFill, roomFits, roomGender, roomsToOffer } from "@/lib/room-status";
import { AppIcon, Glyph } from "@/components/icons";

export type PickRoom = {
  id: string;
  number: string;
  sharing: number;
  rent: number;
  gender: string | null;
  occupantGenders: (string | null)[];
  propertyId: string;
  propertyName: string;
  beds: { id: string; label: string; filled: boolean; who: string | null }[];
};

/**
 * Choose a bed by tapping it on the room cards. "Fill rooms that already have someone" (on by default)
 * shows only rooms where somebody already stays, so fewer rooms are in use. Sets `bedId` (and the rent).
 */
export function BedBoard({ rooms, defaultBed, defaultRent, withRent = true, tenantGender = null, settings }: { rooms: PickRoom[]; defaultBed?: string; /** A rent to start with instead of the room's (a person who already lives here says what they pay). */ defaultRent?: number; withRent?: boolean; tenantGender?: string | null; settings?: ReactNode }) {
  const t = useT();
  // The rent and move-in fields (passed as `settings`) open right under the room card of the chosen bed, so nothing is far down the page.
  const panel = useRef<HTMLDivElement>(null);
  const bedCheck = useRef<HTMLInputElement>(null);
  const picked = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  // The tenant's gender is chosen in the same form. Follow it, so only fitting rooms show.
  const [gender, setGender] = useState<string | null>(tenantGender);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    const form = box.current?.closest("form");
    if (!form) return;
    const read = () => {
      const picked = form.querySelector<HTMLInputElement>('input[name="gender"]:checked');
      if (picked) setGender(picked.value);
    };
    read();
    form.addEventListener("change", read);
    return () => form.removeEventListener("change", read);
  }, []);
  const initialRoom = rooms.find((r) => r.beds.some((b) => b.id === defaultBed));
  const [partlyFirst, setPartlyFirst] = useState(!initialRoom || roomFill(initialRoom.beds) === "PARTLY");
  const [bedId, setBedId] = useState(initialRoom ? defaultBed! : "");
  // After a tap on a bed, bring the opened settings into view with the smallest scroll.
  useEffect(() => {
    bedCheck.current?.setCustomValidity(bedId ? "" : t("pickBed"));
  }, [bedId, t]);
  useEffect(() => {
    if (!picked.current || !bedId) return;
    picked.current = false;
    requestAnimationFrame(() => {
      const top = panel.current?.getBoundingClientRect().top;
      if (top === undefined) return;
      // Only move the page when the settings start too low (or too high) to see. Keep the chosen bed in view just above them.
      if (top > window.innerHeight - 200 || top < 110) window.scrollBy({ top: top - 230, behavior: "smooth" });
    });
  }, [bedId]);
  const [rent, setRent] = useState(defaultRent ? String(defaultRent) : initialRoom ? String(initialRoom.rent) : "");
  const properties = [...new Map(rooms.map((r) => [r.propertyId, r.propertyName])).entries()];
  const [prop, setProp] = useState(initialRoom?.propertyId ?? properties[0]?.[0] ?? "");

  const inProp = useMemo(() => rooms.filter((r) => r.propertyId === prop), [rooms, prop]);
  const fitting = useMemo(() => (showAll ? inProp : inProp.filter((r) => roomFits(r, gender))), [inProp, gender, showAll]);
  const hidden = inProp.length - fitting.length;
  const { rooms: offered, fellBack } = useMemo(() => roomsToOffer(fitting, partlyFirst), [fitting, partlyFirst]);
  const chosen = rooms.flatMap((r) => r.beds.map((b) => ({ r, b }))).find((x) => x.b.id === bedId);
  const chip = (on: boolean) => `rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap ${on ? "bg-brand-600 text-white" : "bg-white text-muted ring-1 ring-line"}`;

  const mismatch = chosen && gender && !roomFits(chosen.r, gender);
  // With the settings open, only the chosen room stays on screen. Nothing else sits between the bed and the Add button.
  const collapsed = !!settings && !!chosen;
  const shown = collapsed ? [chosen.r] : offered;
  return (
    <div className="relative space-y-3" ref={box} data-invalid-box>
      {/* A required field the browser can check: it blocks the save and says what is missing until a bed is chosen. */}
      <input
        ref={bedCheck}
        name="bedId"
        value={bedId}
        required
        tabIndex={-1}
        aria-hidden="true"
        onChange={() => {}}
        onInvalid={(e) => (e.currentTarget as HTMLInputElement).scrollIntoView({ block: "center", behavior: "smooth" })}
        className="pointer-events-none absolute top-24 left-4 h-px w-px opacity-0"
      />
      {!collapsed && properties.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {properties.map(([id, name]) => (
            <button key={id} type="button" className={chip(prop === id)} onClick={() => setProp(id)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {!collapsed && <label className="flex items-start gap-3 rounded-xl bg-brand-50 p-3">
        <input type="checkbox" className="mt-1 h-5 w-5" checked={partlyFirst} onChange={(e) => setPartlyFirst(e.target.checked)} />
        <span>
          <span className="block font-semibold text-brand-900">{t("partlyFirstLabel")}</span>
          <span className="block text-sm text-muted">{t("partlyFirstHint")}</span>
        </span>
      </label>}
      {!collapsed && fellBack && <p className="text-sm text-marigold-700">{t("partlyNone")}</p>}
      {!collapsed && hidden > 0 && (
        <p className="text-sm text-muted">
          {t(gender === "FEMALE" ? "roomsHiddenFemale" : "roomsHiddenMale", { n: hidden })}{" "}
          <button type="button" className="font-semibold text-brand-600 underline" onClick={() => setShowAll(true)}>
            {t("roomsShowAll")}
          </button>
        </p>
      )}
      {!collapsed && showAll && gender && (
        <button type="button" className="text-sm font-semibold text-brand-600 underline" onClick={() => setShowAll(false)}>
          {t("roomsFilterOn")}
        </button>
      )}
      {mismatch && <p className="rounded-xl bg-marigold-100 p-3 text-sm font-semibold text-marigold-700">{t("roomMismatch")}</p>}
      <p className="text-sm font-semibold text-brand-900">{chosen ? t("bedChosen", { r: chosen.r.number, b: chosen.b.label }) : t("pickBed")}</p>
      {shown.length === 0 ? (
        <p className="text-sm text-muted">{t("noVacantBeds")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((room) => {
            const fill = roomFill(room.beds);
            return (
              <Fragment key={room.id}>
              <div className={`card border-2 p-3 ${fill === "PARTLY" ? "border-marigold-400" : "border-dashed border-line"}`} data-room={room.number}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <p className="text-base font-bold text-brand-900">
                    {t("roomN", { n: room.number })}
                    {roomGender(room) && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-muted ring-1 ring-line">{roomGender(room) === "MALE" ? t("roomGenderMale") : t("roomGenderFemale")}</span>}
                  </p>
                  <p className="text-xs text-muted">
                    {room.sharing === 1 ? t("single") : t("sharingN", { n: room.sharing })} · ₹{room.rent.toLocaleString("en-IN")}
                    {t("perBed")}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {room.beds.map((b) =>
                    b.filled ? (
                      <div key={b.id} className="flex min-h-16 flex-col items-center justify-center rounded-xl bg-brand-600 p-2 text-center text-white" aria-disabled="true">
                        <span className="text-xs text-brand-100">{t("bedN", { l: b.label })} · <AppIcon name="user" className="inline h-3.5 w-3.5 align-text-bottom" /></span>
                        <span className="w-full truncate text-sm font-bold">{b.who}</span>
                      </div>
                    ) : (
                      <button
                        key={b.id}
                        type="button"
                        data-bed-id={b.id}
                        onClick={() => {
                          if (bedId === b.id) {
                            // A second tap on the chosen bed lets go of it.
                            setBedId("");
                            setRent("");
                            return;
                          }
                          picked.current = true;
                          setBedId(b.id);
                          setRent(String(room.rent));
                        }}
                        className={`flex min-h-16 flex-col items-center justify-center rounded-xl border-2 p-2 text-center ${
                          bedId === b.id ? "border-brand-600 bg-brand-50 ring-2 ring-brand-500" : "border-dashed border-marigold-400 bg-white hover:bg-marigold-100"
                        }`}
                        aria-pressed={bedId === b.id}
                      >
                        <span className="text-xs font-semibold text-muted">{t("bedN", { l: b.label })}</span>
                        <span className="text-base font-bold text-marigold-700">{bedId === b.id ? "✓" : t("bedEmpty")}</span>
                      </button>
                    ),
                  )}
                </div>
              </div>
              {settings && chosen?.r.id === room.id && (
                <div ref={panel} className="col-span-full space-y-4 rounded-2xl border-2 border-brand-600 bg-brand-50/60 p-4" data-testid="bed-settings">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-base font-bold text-brand-900">{t("bedSettingsTitle", { r: chosen.r.number, b: chosen.b.label })}</p>
                    <button type="button" className="shrink-0 text-sm font-semibold text-brand-600 underline" onClick={() => { setBedId(""); setRent(""); }}>
                      {t("bedChange")}
                    </button>
                  </div>
                  {withRent && (
                    <label className="block sm:max-w-xs">
                      <span className="label">{t("monthlyRentRs")}</span>
                      <input className="input" name="monthlyRent" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} required />
                    </label>
                  )}
                  {settings}
                </div>
              )}
              </Fragment>
            );
          })}
        </div>
      )}
      {settings && !chosen && offered.length > 0 && <p className="rounded-xl bg-canvas p-3 text-sm text-muted">{t("bedSettingsHint")}</p>}
      {withRent && !settings && (
        <label className="block sm:max-w-xs">
          <span className="label">{t("monthlyRentRs")}</span>
          <input className="input" name="monthlyRent" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} required />
        </label>
      )}
    </div>
  );
}
