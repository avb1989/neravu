"use client";

import { useState } from "react";
import { mapUrlFor } from "@/lib/map-link";
import { useT } from "@/lib/i18n/client";

/**
 * The property's place on Google Maps. Two ways: paste a link (open the place in Google Maps, tap Share, copy the link), or tap "Use my current
 * location" while standing at the PG. Sends `mapInput` (the pasted text) and `lat` / `lng` (from the button); the server keeps whichever is filled.
 */
export function MapLocationField({ defaultUrl = "", defaultLat = null, defaultLng = null }: { defaultUrl?: string; defaultLat?: number | null; defaultLng?: number | null }) {
  const t = useT();
  const [input, setInput] = useState(defaultUrl);
  const [lat, setLat] = useState<number | null>(defaultLat);
  const [lng, setLng] = useState<number | null>(defaultLng);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fromButton = lat !== null && lng !== null && input === "";

  const locate = () => {
    setError("");
    if (!navigator.geolocation) return setError(t("mapDenied"));
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLat(Number(p.coords.latitude.toFixed(6)));
        setLng(Number(p.coords.longitude.toFixed(6)));
        setInput("");
        setBusy(false);
      },
      () => {
        setBusy(false);
        setError(t("mapDenied"));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-2" data-testid="map-field">
      <input type="hidden" name="lat" value={fromButton && lat !== null ? String(lat) : ""} />
      <input type="hidden" name="lng" value={fromButton && lng !== null ? String(lng) : ""} />
      <input
        className="input"
        name="mapInput"
        inputMode="url"
        autoComplete="off"
        placeholder={t("mapPaste")}
        value={input}
        maxLength={500}
        data-testid="map-input"
        onChange={(e) => {
          setInput(e.target.value);
          if (e.target.value) {
            setLat(null);
            setLng(null);
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={locate} data-testid="map-locate">
          {busy ? t("mapLocating") : `📍 ${t("mapUseMy")}`}
        </button>
        {(input || fromButton) && (
          <button
            type="button"
            className="text-sm text-muted underline"
            onClick={() => {
              setInput("");
              setLat(null);
              setLng(null);
            }}
          >
            {t("mapClear")}
          </button>
        )}
      </div>
      {fromButton && lat !== null && lng !== null && (
        <p className="text-sm text-green-800" data-testid="map-saved">
          {t("mapGot")}{" "}
          <a className="underline" href={mapUrlFor(lat, lng)} target="_blank" rel="noopener noreferrer">
            {t("mapCheck")}
          </a>
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
