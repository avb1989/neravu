import type { MsgKey } from "./i18n";

import type { IconName } from "@/components/icons";
import { allowed, type Cap, type StaffRole } from "./permissions";

/** An icon from the Neravu set, or WhatsApp's own mark. */
export type NavIcon = IconName | "whatsapp";
export type NavItem = { href: string; key: MsgKey; icon: NavIcon };

const I = {
  home: "home",
  building: "building",
  people: "people",
  staff: "staff",
  phone: "phone",
  message: "whatsapp",
  card: "card",
  rupee: "receipt",
  book: "book",
  flag: "alertchat",
  chart: "chart",
  download: "download",
  bolt: "bolt",
  bell: "bell",
  auto: "bellclock",
  sliders: "gear",
  help: "help",
  grid: "grid",
  wrench: "wrench",
  calendar: "calendar",
  bulb: "bulb",
} as const satisfies Record<string, NavIcon>;

/** Main sections, shown in the desktop sidebar. */
export const NAV: NavItem[] = [
  { href: "/dashboard", key: "navDashboard", icon: I.home },
  { href: "/properties", key: "navProperties", icon: I.building },
  { href: "/tenants", key: "navTenants", icon: I.people },
  { href: "/announce", key: "navWhatsApp", icon: I.message },
  { href: "/payments", key: "navPayments", icon: I.card },
  { href: "/expenses", key: "navExpenses", icon: I.rupee },
  { href: "/bills", key: "navBills", icon: I.auto },
  { href: "/electricity", key: "navElectricity", icon: I.bolt },
  { href: "/leads", key: "navLeads", icon: I.phone },
  { href: "/complaints", key: "navComplaints", icon: I.wrench },
  { href: "/maintenance", key: "navUpkeep", icon: I.calendar },
  { href: "/reports", key: "navReports", icon: I.chart },
  { href: "/tips", key: "navTips", icon: I.bulb },
  { href: "/staff", key: "navStaff", icon: I.staff },
];

/** The four things owners do daily, plus More, on the phone bottom bar. */
export const BOTTOM: NavItem[] = [
  NAV[0],
  NAV[2],
  NAV[4],
  NAV[5],
  { href: "/more", key: "navMore", icon: I.grid },
];

/** Everything, as big tiles on the More screen. */
export const MORE: NavItem[] = [
  ...NAV,

  { href: "/cashbook", key: "navCashbook", icon: I.book },
  { href: "/reminders", key: "navReminders", icon: I.bell },
  { href: "/auto-reminders", key: "navAuto", icon: I.auto },
  { href: "/export", key: "navExport", icon: I.download },
  { href: "/billing", key: "navBilling", icon: I.card },
  { href: "/settings", key: "navSettings", icon: I.sliders },
  { href: "/help", key: "navHelp", icon: I.help },
];

export const navIcon = (href: string): NavIcon => MORE.find((n) => n.href === href)?.icon ?? I.grid;
const pick = (hrefs: string[]) => hrefs.map((h) => MORE.find((n) => n.href === h)!).filter(Boolean);

/** What a caretaker sees in the sidebar, on the phone bottom bar, and on the More screen. */
export const STAFF_NAV: NavItem[] = pick(["/dashboard", "/tenants", "/payments", "/expenses", "/complaints", "/maintenance", "/leads"]);
export const STAFF_BOTTOM: NavItem[] = [...pick(["/dashboard", "/tenants", "/payments", "/expenses"]), { href: "/more", key: "navMore", icon: I.grid }];
export const STAFF_MORE: NavItem[] = pick(["/dashboard", "/tenants", "/payments", "/expenses", "/complaints", "/leads", "/maintenance", "/reminders", "/help"]);

/** Extra screens a role opens up, on top of the caretaker's (the capability each needs: see permissions.ts). */
const CAP_FOR: Record<string, Cap> = {
  "/properties": "rooms.manage",
  "/announce": "messaging.manage",
  "/bills": "expenses.manage",
  "/electricity": "finance.edit",
  "/reports": "reports.view",
  "/tips": "reports.view",
  "/staff": "staff.manage",
  "/cashbook": "finance.view",
  "/auto-reminders": "messaging.manage",
  "/export": "reports.view",
};

type Who = { owner: boolean; roles: StaffRole[] };
const extra = (items: NavItem[], base: NavItem[], who: Who) =>
  items.filter((n) => base.some((b) => b.href === n.href) || (CAP_FOR[n.href] && allowed(who, CAP_FOR[n.href])));

/** The sidebar for this person: everything for the owner; the caretaker's screens plus what their roles add. */
export const navFor = (who: Who): NavItem[] => (who.owner ? NAV : extra(NAV, STAFF_NAV, who));
/** The More screen for this person. */
export const moreFor = (who: Who): NavItem[] => (who.owner ? MORE : extra(MORE, STAFF_MORE, who));

/** Screens that are opened from another screen's own button, so they do not need a tile of their own (Auto reminders is a button on Remind overdue). */
const OPENED_FROM_ELSEWHERE = new Set(["/auto-reminders"]);

/**
 * The tiles shown on the More screen: everything the person can open, except what is already on the bottom bar (the phone shows the bar under More, so
 * Home, Tenants, Payments and Expenses would be there twice) and the screens that have a button on another screen. The full list (`moreFor`) still
 * names every screen, because the top bar needs it to show a screen's title.
 */
export const moreTiles = (who: Who): NavItem[] => {
  const bar = new Set((who.owner ? BOTTOM : STAFF_BOTTOM).map((n) => n.href));
  return moreFor(who).filter((n) => !bar.has(n.href) && !OPENED_FROM_ELSEWHERE.has(n.href));
};
