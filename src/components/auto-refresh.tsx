"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reloads the page's data every few seconds, a limited number of times (waiting for a payment to be confirmed). */
export function AutoRefresh({ every = 4000, times = 15 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      router.refresh();
      if (++n >= times) clearInterval(id);
    }, every);
    return () => clearInterval(id);
  }, [router, every, times]);
  return null;
}
