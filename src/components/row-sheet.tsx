"use client";

import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/sheet";

/** A card area that opens a sheet with the details when tapped (or pressed with the keyboard). Buttons outside it stay their own. */
export function RowSheet({ title, sheet, children, testid }: { title: string; sheet: ReactNode; children: ReactNode; testid?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div role="button" tabIndex={0} className="cursor-pointer" data-testid={testid} onClick={() => setOpen(true)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(true))}>
        {children}
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {sheet}
      </Sheet>
    </>
  );
}
