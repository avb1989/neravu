/** "8500.37": the amount a tenant is asked to pay over UPI, rupees plus their paise tag. */
export function taggedAmount(rupees: number, paise: number | null | undefined): string {
  const p = paise && paise > 0 && paise < 100 ? paise : 0;
  return `${Math.max(0, Math.round(rupees))}.${String(p).padStart(2, "0")}`;
}

/** "₹8,500.37" for showing to people. */
export function taggedRupees(rupees: number, paise: number | null | undefined): string {
  const [r, p] = taggedAmount(rupees, paise).split(".");
  return `₹${Number(r).toLocaleString("en-IN")}.${p}`;
}
