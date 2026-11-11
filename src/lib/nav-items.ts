import type { MsgKey } from "./i18n";

import type { IconName } from "@/components/icons";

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
} as const satisfies Record<string, NavIcon>;

/** Main sections, shown in the desktop sidebar. */
export const NAV: NavItem[] = [
  { href: "/dashboard", key: "navDashboard", icon: I.home },
  { href: "/properties", key: "navProperties", icon: I.building },
  { href: "/tenants", key: "navTenants", icon: I.people },
  { href: "/announce", key: "navWhatsApp", icon: I.message },
  { href: "/payments", key: "navPayments", icon: I.card },
  { href: "/expenses", key: "navExpenses", icon: I.rupee },
  { href: "/electricity", key: "navElectricity", icon: I.bolt },
  { href: "/leads", key: "navLeads", icon: I.phone },
  { href: "/complaints", key: "navComplaints", icon: I.flag },
  { href: "/maintenance", key: "navUpkeep", icon: I.wrench },
  { href: "/reports", key: "navReports", icon: I.chart },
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
  { href: "/settings", key: "navSettings", icon: I.sliders },
  { href: "/help", key: "navHelp", icon: I.help },
];

export const navIcon = (href: string): NavIcon => MORE.find((n) => n.href === href)?.icon ?? I.grid;
const pick = (hrefs: string[]) => hrefs.map((h) => MORE.find((n) => n.href === h)!).filter(Boolean);

/** What a caretaker sees in the sidebar, on the phone bottom bar, and on the More screen. */
export const STAFF_NAV: NavItem[] = pick(["/dashboard", "/tenants", "/payments", "/expenses", "/complaints", "/maintenance", "/leads"]);
export const STAFF_BOTTOM: NavItem[] = [...pick(["/dashboard", "/tenants", "/payments", "/expenses"]), { href: "/more", key: "navMore", icon: I.grid }];
export const STAFF_MORE: NavItem[] = pick(["/dashboard", "/tenants", "/payments", "/expenses", "/complaints", "/leads", "/maintenance", "/reminders", "/help"]);
