"use client";

import { useState } from "react";
import { ActionForm, type FormAction } from "@/components/action-form";
import { ShotFile } from "@/components/shot-file";
import { WhyScreenshot } from "@/components/why-screenshot";
import { PaymentCelebration } from "@/components/payment-celebration";
import { useT } from "@/lib/i18n/client";

/** Pick the payment screenshot for one due, see what will be checked, and send it. The button stays off until a picture is chosen. */
export function ScreenshotUpload({
  action,
  amount,
  who = "",
}: {
  action: FormAction;
  amount: string;
  who?: string;
}) {
  const t = useT();
  const [picked, setPicked] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  return (
    <>
      {celebrate && (
        <PaymentCelebration
          amount={amount}
          who={who}
          onDone={() => setCelebrate(false)}
        />
      )}
      <ActionForm
        action={action}
        submitLabel={t("pxSend", { amt: amount })}
        submitClassName="btn-primary w-full justify-center"
        className="space-y-3"
        submitDisabled={!picked}
        onSuccess={() => setCelebrate(true)}
      >
        <ShotFile amount={amount} onPick={setPicked} />
        <WhyScreenshot />
      </ActionForm>
    </>
  );
}
