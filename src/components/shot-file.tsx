"use client";

import { useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";

const SHRINK_ABOVE = 1_500_000; // bytes: a normal screenshot is left alone
const LIMIT = 3_800_000; // the server takes at most 4 MB per request

/** The screenshot picker. A big picture (a photo of the screen, a very large screenshot) is shrunk on the phone first, so the upload never fails on size. */
export function ShotFile({ label }: { label: string }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");
  return (
    <div>
      <input
        ref={ref}
        name="screenshot"
        type="file"
        accept="image/*"
        required
        className="input"
        data-testid="shot-file"
        aria-label={label}
        onChange={async (e) => {
          setMsg("");
          const input = e.currentTarget;
          let file = input.files?.[0];
          if (!file) return;
          // While the picture is being shrunk the form cannot be sent: the browser stops the submit until this is cleared.
          input.setCustomValidity(t("pxWait"));
          if (file.size > SHRINK_ABOVE) {
            try {
              const { base64 } = await shrinkImage(file, 2200, 0.88);
              const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
              file = new File([bytes], "screenshot.jpg", { type: "image/jpeg" });
              const dt = new DataTransfer();
              dt.items.add(file);
              input.files = dt.files;
            } catch {
              /* the browser could not open it: the server will say so */
            }
          }
          input.setCustomValidity("");
          if (file.size > LIMIT) {
            input.value = "";
            setMsg(t("pxBig"));
          }
        }}
      />
      {msg && <p className="mt-1 text-sm text-red-700" role="alert" data-testid="shot-size-error">{msg}</p>}
    </div>
  );
}
