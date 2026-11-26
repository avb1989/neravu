"use client";

import { useRef, useState } from "react";
import { DropZone } from "@/components/drop-zone";
import { useT } from "@/lib/i18n/client";
import { shrinkImage } from "@/lib/image";

/** Take or choose a photo; shrunk in the browser; carried in a hidden field. */
export function PhotoPick({ name, label, testid, onPick }: { name: string; label: string; testid: string; onPick?: (has: boolean) => void }) {
  const t = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <DropZone kind="button" compact onClick={() => ref.current?.click()} title={busy ? t("clReading") : img ? t("mtPhotoChange") : label}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`data:image/jpeg;base64,${img}`} alt="" className="mt-2 h-14 w-20 rounded-lg object-cover" />
        ) : null}
      </DropZone>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        data-testid={testid}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          const s = await shrinkImage(f).catch(() => null);
          e.target.value = "";
          setBusy(false);
          if (s) {
            setImg(s.base64);
            onPick?.(true);
          }
        }}
      />
      {img && <input type="hidden" name={name} value={img} />}
    </div>
  );
}
