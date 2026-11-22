"use client";

import { useEffect } from "react";

/**
 * Marks a required field with a red border when the browser says it is empty or wrong, after a save was tried.
 * It lives once in the root layout, so every form in Neravu gets it. The border goes away as soon as the field is fixed.
 * A radio group (gender) marks its whole group. A field can name a bigger box to mark with data-invalid-box (the bed picker).
 */
export function RequiredMarker() {
  useEffect(() => {
    const target = (el: Element) => {
      if (el instanceof HTMLInputElement && el.type === "radio") return el.closest("fieldset") ?? el;
      return el.closest("[data-invalid-box]") ?? el;
    };
    const onInvalid = (e: Event) => {
      const el = e.target as Element;
      target(el).classList.add("nv-invalid");
    };
    const onFix = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return;
      const box = target(el);
      if (!box.classList.contains("nv-invalid")) return;
      if (el.checkValidity()) box.classList.remove("nv-invalid");
    };
    // "invalid" does not bubble, so it is caught on the way down.
    document.addEventListener("invalid", onInvalid, true);
    document.addEventListener("input", onFix, true);
    document.addEventListener("change", onFix, true);
    return () => {
      document.removeEventListener("invalid", onInvalid, true);
      document.removeEventListener("input", onFix, true);
      document.removeEventListener("change", onFix, true);
    };
  }, []);
  return null;
}
