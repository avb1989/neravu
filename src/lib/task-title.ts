import type { TFn } from "./i18n";

type Params = Record<string, string | number | boolean>;

/**
 * The words for one job on the Today list, the same in the portal, the history page and the 8 PM message. Ages are said in days once they pass two days
 * ("open for 3 days", not "open for 72h"), and a service that is late says by how much.
 */
export function taskTitle(t: TFn, kind: string, params: unknown, fmt: { amt: (n: number) => string; date?: (iso: string) => string }): string {
  const p = (params ?? {}) as Params;
  const vars: Record<string, string | number> = { ...(p as Record<string, string | number>), amt: fmt.amt(Number(p.amt ?? 0)), days: Number(p.days ?? 0), date: p.date && fmt.date ? fmt.date(String(p.date)) : String(p.date ?? "") };
  if (kind === "COMPLAINT") {
    const h = Number(p.hours ?? 0);
    vars.age = h >= 48 ? t("tkAgeDays", { n: Math.floor(h / 24) }) : t("tkAgeHours", { n: Math.max(1, h) });
  }
  if (kind === "SERVICE" && Number(p.late ?? 0) > 0) return t("tk_SERVICE_LATE" as Parameters<TFn>[0], { ...vars, n: Number(p.late) });
  return t(`tk_${kind}` as Parameters<TFn>[0], vars);
}
