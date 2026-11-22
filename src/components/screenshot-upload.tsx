"use client";

import { useState } from "react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { ShotFile } from "@/components/shot-file";
import { WhyScreenshot } from "@/components/why-screenshot";
import { useT } from "@/lib/i18n/client";

/** Pick the payment screenshot for one due, see what will be checked, and send it. The button stays off until a picture is chosen. */
export function ScreenshotUpload({ action, amount }: { action: FormAction; amount: string }) {
  const t = useT();
  const [picked, setPicked] = useState(false);
  return (
    <ActionForm action={action} submitLabel={t("pxSend", { amt: amount })} submitClassName="btn-primary w-full justify-center" className="space-y-3" submitDisabled={!picked}>
      <ShotFile amount={amount} onPick={setPicked} />
      <WhyScreenshot />
    </ActionForm>
  );
}
