"use client";

import { useEffect, useState } from "react";
import { PaymentCelebration } from "@/components/payment-celebration";

/**
 * Plays the payment confirmation once for a payment that was saved a moment ago.
 * The page is shown again as soon as the screenshot is saved, so the upload form is already gone then:
 * this lives on the page itself and is told by the server which payment is new.
 */
export function CelebrateOnPaid({ id, amount, who }: { id: number; amount: string; who: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const key = `nv-celebrated-${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* private mode: it may play again on a reload, which is fine */
    }
    setShow(true);
  }, [id]);
  return show ? <PaymentCelebration amount={amount} who={who} onDone={() => setShow(false)} /> : null;
}
