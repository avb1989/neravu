// What a PG looks after: machines and regular jobs ("things"), with an icon, where they belong and the
// usual gap between services. Pure, so it is easy to test.
import { addDays } from "./dates";
import type { ServiceCategory } from "./upkeep";

export type ThingType = {
  key: string;
  icon: string;
  area: ServiceCategory;
  /** Usual days between services; 0 = no regular service (kept for warranty / service contract). */
  every: number;
  /** A machine has a warranty and maybe a service contract (AMC). */
  machine: boolean;
  /** Message key for its name. */
  label: string;
};

export const THING_TYPES: ThingType[] = [
  { key: "RO", icon: "💧", area: "WATER", every: 120, machine: true, label: "th_RO" },
  { key: "TANK", icon: "🛢️", area: "WATER", every: 90, machine: false, label: "th_TANK" },
  { key: "SUMP", icon: "🕳️", area: "WATER", every: 180, machine: false, label: "th_SUMP" },
  { key: "PUMP", icon: "⚙️", area: "WATER", every: 180, machine: true, label: "th_PUMP" },
  { key: "GEYSER", icon: "🚿", area: "APPLIANCE", every: 180, machine: true, label: "th_GEYSER" },
  { key: "AC", icon: "❄️", area: "APPLIANCE", every: 90, machine: true, label: "th_AC" },
  { key: "WASHER", icon: "👕", area: "APPLIANCE", every: 90, machine: true, label: "th_WASHER" },
  { key: "FRIDGE", icon: "🧊", area: "APPLIANCE", every: 180, machine: true, label: "th_FRIDGE" },
  { key: "GENSET", icon: "⚡", area: "ELECTRICAL", every: 90, machine: true, label: "th_GENSET" },
  { key: "LIFT", icon: "🛗", area: "BUILDING", every: 30, machine: true, label: "th_LIFT" },
  { key: "EXTINGUISHER", icon: "🧯", area: "SAFETY", every: 365, machine: true, label: "th_EXTINGUISHER" },
  { key: "CCTV", icon: "📹", area: "SAFETY", every: 90, machine: true, label: "th_CCTV" },
  { key: "PEST", icon: "🐜", area: "PEST", every: 60, machine: false, label: "th_PEST" },
  { key: "DEEPCLEAN", icon: "🧽", area: "HOUSEKEEPING", every: 30, machine: false, label: "th_DEEPCLEAN" },
];

/** Ready cleaning lists, offered in the same picker. Keys match CHECKLIST_PRESETS. */
export const LIST_TYPES = [
  { key: "ck_DAILY", icon: "🧹", label: "ck_DAILY" },
  { key: "ck_KITCHEN", icon: "🍳", label: "ck_KITCHEN" },
  { key: "ck_WEEKLY", icon: "🗓️", label: "ck_WEEKLY" },
];

export const thingType = (kind: string | null | undefined) => THING_TYPES.find((t) => t.key === kind) ?? null;

const AREA_ICON: Record<string, string> = { WATER: "💧", PEST: "🐜", HOUSEKEEPING: "🧹", KITCHEN: "🍳", APPLIANCE: "🔌", ELECTRICAL: "⚡", SAFETY: "🧯", BUILDING: "🏢", OTHER: "🔧" };
export const thingIcon = (t: { kind: string | null; category: string }) => thingType(t.kind)?.icon ?? AREA_ICON[t.category] ?? "🔧";

/** Areas in the order "Our list" shows them. */
export const AREAS = ["WATER", "HOUSEKEEPING", "PEST", "KITCHEN", "APPLIANCE", "ELECTRICAL", "SAFETY", "BUILDING", "OTHER"] as const;

/** Has a regular service (as opposed to a machine kept only for its dates). */
export const scheduled = (j: { everyDays: number }) => j.everyDays > 0;

/** "When was it last done?" in the setup picker. */
export type LastDone = "month" | "quarter" | "longer" | "unsure";

/**
 * The first due date from a rough "last done". Never in the past: something overdue is due today.
 * "Not sure" gives a week, so it shows up soon without being marked late.
 */
export function firstDue(every: number, last: LastDone, today: Date): Date {
  if (every <= 0) return today;
  if (last === "unsure") return addDays(today, 7);
  const ago = last === "month" ? 15 : last === "quarter" ? 60 : every;
  const due = addDays(today, every - ago);
  return due < today ? today : due;
}

/** Plain "Every 3 months" style wording: months when it divides evenly, else weeks or days. */
export function everyText(days: number): { unit: "none" | "day" | "week" | "month" | "year"; n: number } {
  if (days <= 0) return { unit: "none", n: 0 };
  if (days % 365 === 0) return { unit: "year", n: days / 365 };
  if (days % 30 === 0) return { unit: "month", n: days / 30 };
  if (days % 7 === 0) return { unit: "week", n: days / 7 };
  return { unit: "day", n: days };
}
