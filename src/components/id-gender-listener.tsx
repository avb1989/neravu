"use client";

import { useEffect, useRef } from "react";

/**
 * Sits inside the gender choice. When the ID proof box reads an Aadhaar card it tells the form the gender, and this picks it, but only when
 * nobody has picked one yet (or the pick is still the one it made): a choice the person made, or one already saved, is never overridden.
 */
export function IdGenderListener() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const fs = ref.current?.closest("fieldset");
    const form = ref.current?.closest("form");
    if (!fs || !form) return;
    let mine: string | null = null;
    const on = (e: Event) => {
      const g = (e as CustomEvent<string>).detail;
      const radios = [...fs.querySelectorAll<HTMLInputElement>("input[type=radio][name=gender]")];
      const picked = radios.find((r) => r.checked);
      if (picked && picked.value !== mine) return;
      const target = radios.find((r) => r.value === g);
      if (!target) return;
      target.checked = true;
      target.dispatchEvent(new Event("change", { bubbles: true }));
      mine = g;
      fs.setAttribute("data-from-id", g);
    };
    form.addEventListener("neravu:id-gender", on);
    return () => form.removeEventListener("neravu:id-gender", on);
  }, []);
  return <span ref={ref} hidden />;
}
