/**
 * Who may do what. One account can hold several roles (a caretaker who is also the manager), and what each role may
 * do comes from this one table (docs/PERSONAS.md). The owner may do everything. Caretakers keep the day-to-day pages
 * that were always open to them (requireActor); the roles below add more.
 *
 * Owner only, always: settings and payment set-up, approvals of costs above the limit, deposit refunds and
 * deleting records.
 */
export const STAFF_ROLES = ["CARETAKER", "MANAGER", "ACCOUNTANT", "CO_OWNER"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export type Cap =
  | "tenants.manage" // add, edit, import and exit tenants; new joiners; register; agreements
  | "rooms.manage" // properties, rooms and beds; maintenance set-up
  | "finance.view" // cash book, money drill-downs, payment exports
  | "finance.edit" // bank check, confirming payments, electricity, closing the day
  | "expenses.manage" // delete and fix expenses
  | "staff.manage" // the Caretakers page
  | "reports.view" // reports and data exports
  | "messaging.manage" // announcements and automatic reminders
  | "repairs.manage"; // forward a repair to a fixer, close it with the bill, reopen it

const MATRIX: Record<Cap, StaffRole[]> = {
  "tenants.manage": ["MANAGER", "CO_OWNER"],
  "rooms.manage": ["MANAGER", "CO_OWNER"],
  "finance.view": ["ACCOUNTANT", "CO_OWNER", "MANAGER"],
  "finance.edit": ["ACCOUNTANT", "CO_OWNER"],
  "expenses.manage": ["ACCOUNTANT", "CO_OWNER", "MANAGER"],
  "staff.manage": ["MANAGER", "CO_OWNER"],
  "reports.view": ["ACCOUNTANT", "CO_OWNER", "MANAGER"],
  "messaging.manage": ["MANAGER", "CO_OWNER"],
  // Repairs are run by the people on the ground. An accountant or co-owner can look but not close.
  "repairs.manage": ["CARETAKER", "MANAGER"],
};

export const CAPS = Object.keys(MATRIX) as Cap[];

export const isStaffRole = (r: string): r is StaffRole => (STAFF_ROLES as readonly string[]).includes(r);

/** "MANAGER,CARETAKER" -> ["MANAGER","CARETAKER"]. Anything unknown is dropped; nobody has no role. */
export function parseRoles(value: string | null | undefined): StaffRole[] {
  const out = (value ?? "").split(",").map((r) => r.trim().toUpperCase()).filter(isStaffRole);
  return out.length ? [...new Set(out)] : ["CARETAKER"];
}

export const joinRoles = (roles: StaffRole[]): string => (roles.length ? [...new Set(roles)].join(",") : "CARETAKER");

/** May someone with these roles do this? `owner` is true for the owner's own sign-in. */
export function allowed(who: { owner: boolean; roles: StaffRole[] }, cap: Cap): boolean {
  if (who.owner) return true;
  return who.roles.some((r) => MATRIX[cap].includes(r));
}

/** Only the owner hands out the roles that carry money or people powers. A manager may add caretakers. */
export const grantableBy = (ownerSigned: boolean): StaffRole[] => (ownerSigned ? [...STAFF_ROLES] : ["CARETAKER"]);
