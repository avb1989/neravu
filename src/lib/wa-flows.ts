/**
 * Every WhatsApp message Neravu sends, and every kind of message it answers: what scenario it covers, what triggers it,
 * when it goes out, and who gets it. This is the one list the "WhatsApp" page shows.
 *
 * KEEP THIS IN STEP WITH THE CODE. Add an entry when a WhatsApp message is added, change it when one changes, and remove it when
 * one is removed (then add a line to WA_CHANGES). A test (wa-flows.test.ts) fails when a source file that sends WhatsApp
 * messages is not listed here, or when a listed file no longer exists.
 */
export type WaGroup = "tenants" | "leads" | "owner" | "staff" | "replies";
export type WaKind = "AUTO" | "EVENT" | "REPLY";

export type WaFlow = {
  id: string;
  group: WaGroup;
  /** AUTO: a daily job at a set time. EVENT: when something happens in the app. REPLY: an answer to a message that came in. */
  kind: WaKind;
  title: string;
  /** The situation it covers. */
  scenario: string;
  /** What starts it. */
  trigger: string;
  /** When it goes out. */
  when: string;
  /** Who gets it. */
  who: string;
  /** Can the owner switch it off, and where. */
  off: string;
  /** The wording, shortened (English; it goes out in the person's own language). */
  sample: string;
  /** The source files that send it (checked by the test). */
  sources: string[];
};


export const WA_FLOWS: WaFlow[] = [
  // ---------------------------------------------------------------- leads
  {
    id: "lead-beds", group: "leads", kind: "AUTO", title: "A bed is coming free",
    scenario: "A tenant is leaving within 60 days, so there will be a free bed.",
    trigger: "Open leads who enquired for that PG in the last 60 days. Each lead hears about each bed once, at most one message a day.",
    when: "Every day at 9:00 AM.",
    who: "The lead.",
    off: "No.",
    sample: "A bed will be free at {PG} from 20 Dec.",
    sources: ["src/lib/lead-beds.ts"],
  },
  // ---------------------------------------------------------------- owner
  {
    id: "owner-problem", group: "owner", kind: "EVENT", title: "Problem or breakdown from a photo",
    scenario: "A caretaker sent a photo of something broken.",
    trigger: "A photo the reader recognises as a problem, sent from a caretaker's WhatsApp.",
    when: "At once.",
    who: "The owner, with Fixed and Open buttons.",
    off: "No.",
    sample: "Ravi sent a problem: broken bulb in the corridor.",
    sources: ["src/lib/wa-care.ts"],
  },
  {
    id: "admin-signup", group: "owner", kind: "EVENT", title: "New sign-up waiting for approval (to the Neravu admin)",
    scenario: "Someone creates a new Neravu account on the website.",
    trigger: "A new account is created. It cannot be used until the admin approves it (Admin, Approvals).",
    when: "At once.",
    who: "The person who runs Neravu (the admin WhatsApp number, set in ADMIN_ALERT_PHONE).",
    off: "No.",
    sample: "New sign-up waiting for your approval: Ravi, 98xxxxxx12. Approve or reject: https://neravupg.com/admin/approvals",
    sources: ["src/lib/admin-alert.ts"],
  },
  {
    id: "owner-cash", group: "owner", kind: "EVENT", title: "Caretaker collected cash",
    scenario: "A caretaker took cash from a tenant.",
    trigger: "The caretaker records a cash payment.",
    when: "At once.",
    who: "The owner.",
    off: "Yes: live money alerts (Maintenance settings).",
    sample: "Ravi collected ₹7,000 cash from Priya.",
    sources: ["src/lib/money-alerts.ts"],
  },
  {
    id: "owner-expense", group: "owner", kind: "EVENT", title: "Caretaker added an expense",
    scenario: "A caretaker spent money.",
    trigger: "The caretaker adds an expense in the app or by sending a bill photo.",
    when: "At once.",
    who: "The owner.",
    off: "Yes: live money alerts (Maintenance settings).",
    sample: "Ravi added an expense: ₹450 for plumber (paid by cash).",
    sources: ["src/lib/money-alerts.ts"],
  },
  {
    id: "owner-repair-cost", group: "owner", kind: "EVENT", title: "Repair cost above your limit",
    scenario: "A repair was closed with a cost above the owner's approval limit.",
    trigger: "A repair is closed with an amount over the limit set in Settings.",
    when: "At once.",
    who: "The owner.",
    off: "Set the limit in Settings.",
    sample: "Repair at {PG}: ₹4,500 for geyser (above your ₹3,000 limit). Closed by Ravi.",
    sources: ["src/app/actions/repairs.ts"],
  },
  {
    id: "owner-early-leave", group: "owner", kind: "EVENT", title: "A tenant was allowed to leave early",
    scenario: "A move-out date earlier than the notice period was allowed, with a reason.",
    trigger: "The owner or a manager ticks Leave earlier and writes a reason.",
    when: "At once.",
    who: "The owner.",
    off: "No.",
    sample: "Ravi let Priya leave on 3 Dec, earlier than the 30-day notice (earliest 19 Dec). Reason: family emergency.",
    sources: ["src/lib/notice-check.ts"],
  },
  {
    id: "owner-held-cash", group: "owner", kind: "AUTO", title: "Cash held for 3+ days",
    scenario: "A caretaker has held tenants' cash for 3 days or more.",
    trigger: "Cash recorded by a caretaker and not yet handed over.",
    when: "Mornings, 7:30 AM, once a day while it is held.",
    who: "The owner.",
    off: "No.",
    sample: "Ravi has held ₹14,000 of tenants' cash for 4 days. Collect it and tap Confirm handover.",
    sources: ["src/lib/owner-nudges.ts"],
  },
  {
    id: "owner-cash-book", group: "owner", kind: "AUTO", title: "Cash book not closed",
    scenario: "There was cash in or out today and the day is not closed.",
    trigger: "Cash movement today with no day close.",
    when: "9:00 PM.",
    who: "The owner.",
    off: "No.",
    sample: "Today's cash book is not closed yet (cash expected: ₹12,400). Count the cash and close the day.",
    sources: ["src/lib/owner-nudges.ts"],
  },
  {
    id: "owner-month", group: "owner", kind: "AUTO", title: "Last month in numbers",
    scenario: "A summary of last month.",
    trigger: "The 1st of the month.",
    when: "7:30 AM on the 1st.",
    who: "The owner.",
    off: "No.",
    sample: "November: rent for the month ₹2.4L, costs ₹90K, profit ₹1.5L. Tenants owe ₹30K now.",
    sources: ["src/lib/owner-nudges.ts"],
  },
  {
    id: "owner-electricity", group: "owner", kind: "AUTO", title: "Electricity bills to enter",
    scenario: "The last month's electricity has not been entered for some rooms.",
    trigger: "The 1st of the month, for owners who already enter electricity bills: rooms people lived in last month with no bill entered yet.",
    when: "7:30 AM on the 1st.",
    who: "The owner.",
    off: "No.",
    sample: "Electricity for November is still to be entered for 4 room(s).",
    sources: ["src/lib/owner-nudges.ts"],
  },
  {
    id: "owner-leads", group: "owner", kind: "AUTO", title: "Leads to call back today",
    scenario: "Leads whose follow-up date is today (or has passed).",
    trigger: "Open leads (new, contacted, visit) whose follow-up date is today, or passed in the last 14 days.",
    when: "Mornings, 7:30 AM, once a day.",
    who: "The owner.",
    off: "No.",
    sample: "Call back today (3): Meena 98450…, …",
    sources: ["src/lib/owner-nudges.ts"],
  },
  {
    id: "bank-check-reminder", group: "owner", kind: "AUTO", title: "Payments waiting for the bank check",
    scenario: "UPI payments have waited 3 days or more to be checked against the bank.",
    trigger: "Waiting payments older than 3 days.",
    when: "Mornings, 7:30 AM, then again every 3 days until nothing is waiting that long.",
    who: "The owner and staff whose role can do the bank check (accountant, co-owner).",
    off: "No.",
    sample: "4 payments have been waiting more than 3 days to be checked against your bank (oldest 12 Nov). Upload your bank statement in Payments → Bank check.",
    sources: ["src/lib/owner-nudges.ts", "src/lib/wa-staff.ts"],
  },
  {
    id: "owner-report", group: "owner", kind: "AUTO", title: "Daily report",
    scenario: "How the day went: jobs done, not done, skipped, and money.",
    trigger: "Every day, for owners who have the care report switched on.",
    when: "7:30 PM.",
    who: "The owner.",
    off: "Yes: the evening care report (Maintenance settings).",
    sample: "Today: 8 of 10 jobs done, 1 skipped. Collected ₹7,000.",
    sources: ["src/lib/care-daily.ts"],
  },
  {
    id: "owner-late", group: "owner", kind: "AUTO", title: "A job is late, or a checklist keeps being missed",
    scenario: "A regular job is days late, or a daily checklist was missed 3 days in a row.",
    trigger: "Regular jobs and daily checklists in Maintenance.",
    when: "Mornings, 7:30 AM, once for each case.",
    who: "The owner.",
    off: "Yes: daily care messages (Maintenance settings).",
    sample: "RO service is 5 days late at {PG}.",
    sources: ["src/lib/care-daily.ts"],
  },
  {
    id: "owner-test", group: "owner", kind: "EVENT", title: "Test messages",
    scenario: "Checking that WhatsApp is connected.",
    trigger: "The owner taps a test button in Automatic reminders.",
    when: "At once.",
    who: "The owner.",
    off: "Only when tapped.",
    sample: "Neravu test message: WhatsApp is working.",
    sources: ["src/app/actions/wa-check.ts", "src/app/actions/auto-reminders.ts"],
  },
  // ---------------------------------------------------------------- caretakers and staff
  {
    id: "staff-morning", group: "staff", kind: "AUTO", title: "Today's jobs",
    scenario: "What the caretaker has to do today, with bills and photos still to send.",
    trigger: "Today's task list, regular jobs, daily checklists, bills still needed.",
    when: "7:30 AM.",
    who: "Each caretaker (the owner, if there is none).",
    off: "Yes: daily care messages (Maintenance settings).",
    sample: "Good morning Ravi. Today: 6 jobs. RO service, cleaning checklist…",
    sources: ["src/lib/care-daily.ts"],
  },
  {
    id: "staff-evening", group: "staff", kind: "AUTO", title: "What is left today",
    scenario: "Jobs still open in the evening.",
    trigger: "Only when something is left.",
    when: "5:30 PM.",
    who: "Each caretaker (the owner, if there is none).",
    off: "Yes: daily care messages (Maintenance settings).",
    sample: "Still left today: 2 jobs, cleaning checklist (1 of 3 left).",
    sources: ["src/lib/care-daily.ts"],
  },
  {
    id: "staff-alerts", group: "staff", kind: "EVENT", title: "Something new to act on",
    scenario: "A tenant reported a problem, asked for the deposit back, or reopened a repair; or a new enquiry came in.",
    trigger: "The tenant reports in My PG, asks for the deposit back, or taps Still not fixed; someone fills the enquiry form.",
    when: "At once.",
    who: "Every active caretaker, or the owner if there is none (a reopened repair goes to the owner and all staff).",
    off: "No.",
    sample: "Priya (Room 103) reported a problem: no water. / New enquiry for {PG}: Meena, 98450…. Call them.",
    sources: ["src/lib/wa-staff.ts", "src/app/actions/mypg.ts", "src/app/actions/leads.ts"],
  },
  // ---------------------------------------------------------------- replies
  {
    id: "reply-bills", group: "replies", kind: "REPLY", title: "A bill or work photo from the owner or a caretaker",
    scenario: "The owner or a caretaker sends a photo (a bill, or proof of a job), or types a short message like \"groceries 1500\", to the Neravu number.",
    trigger: "A photo or message from a known owner or caretaker number.",
    when: "Straight away.",
    who: "The sender: asks what it is, the amount and the expense category (understood from the words, even with spelling mistakes, plurals or Kannada, Telugu and Hindi words), lets them change the category from a list, asks which PG it is for (a list, the one used last on top, and \"All properties\" as the last row for a shared expense) when the owner has more than one (after Yes, for a photo or a typed expense), and confirms what was saved, with buttons.",
    off: "No.",
    sample: "Add ₹1,500 to expenses? Category: Groceries [Yes] [Change category] [No] / Which PG is this for? [list] / ✅ Added ₹1,500 (Groceries) to Sunrise PG.",
    sources: ["src/lib/wa-bills.ts", "src/lib/wa-care.ts", "src/lib/wa-property.ts"],
  },
  {
    id: "reply-tenant", group: "replies", kind: "REPLY", title: "A tenant writes to the Neravu number",
    scenario: "A tenant sends a screenshot or any message. Payments are not taken on WhatsApp.",
    trigger: "A message from a tenant's number.",
    when: "At once, once a day for each tenant.",
    who: "The tenant: told to pay and upload proof in My PG, with their link and the manager's number.",
    off: "No.",
    sample: "Rent is paid and proved in My PG only, not on WhatsApp… Talk to the manager: {phone}.",
    sources: ["src/lib/wa-tenant.ts"],
  },
  {
    id: "reply-unknown", group: "replies", kind: "REPLY", title: "A number Neravu does not know",
    scenario: "Someone who is not an owner, caretaker or tenant writes.",
    trigger: "A message from an unknown number.",
    when: "At once.",
    who: "The sender: a short reply saying the number is not added to any PG.",
    off: "No.",
    sample: "This number is not added to any PG. Ask your owner to add you as a caretaker.",
    sources: ["src/lib/wa-bills.ts"],
  },
];

/** Source files that only carry messages for the flows above or define how they are sent. Each must still exist. */
export const WA_INFRA = ["src/lib/whatsapp.ts", "src/lib/wa-staff.ts", "src/lib/wa-care.ts"];

/** Newest first. Add a line whenever a WhatsApp message is added, changed or removed. */
export const WA_CHANGES: { date: string; change: "added" | "changed" | "removed"; text: string }[] = [
  { date: "2026-12-01", change: "changed", text: "Bill photos work as before: the photo is read at once and Neravu asks \"Add ₹X? Yes / Change category / No\". With more than one PG, \"Which PG?\" comes after Yes, not before the photo is read." },
  { date: "2026-11-30", change: "changed", text: "Last month in numbers (the 1st of the month) now shows the rent for the month, whether it was paid or not, instead of the money received, and the profit is that minus the month's real cost. Tenants who owe still show in \"owe now\"." },
  { date: "2026-11-29", change: "changed", text: "Which PG? now ends with an \"All properties\" row, for an expense that belongs to every PG. It is saved with no PG, which the portal shows as \"All or general\" and the reports share out by beds." },
  { date: "2026-11-28", change: "changed", text: "Which PG? now comes first for any photo (a bill, work proof, a problem, equipment) when the owner has more than one PG: Neravu asks before it reads the photo, then matches services and checklists of that PG only. A typed expense like \"groceries 1500\" still asks after Yes." },
  { date: "2026-11-27", change: "added", text: "Which PG? When an owner has more than one PG, a bill or an expense, or a problem, sent on WhatsApp now asks \"Which PG is this for?\" (a list; the PG that person used last is on top) after they tap Yes, and the reply says which PG it went to. With one PG nothing is asked. Before, these were saved with no PG." },
  { date: "2026-11-27", change: "removed", text: "Nothing is sent to tenants on WhatsApp any more: welcome, rent reminders, receipts, payment not found or not received, refund paid, move-out reminder, agreement changed, repair updates and announcements. Tenants get these as an alert on their phone (if they turned alerts on), by email (if they gave one) and in My PG. A tenant who writes to the Neravu number still gets the short reply that points to My PG. Owners and caretakers are unchanged." },
  { date: "2026-11-26", change: "changed", text: "Tenant messages (welcome, rent reminders, receipts, payment not found or not received, refund paid, move-out reminder, agreement changed, repair updates, announcements) and the team's \"something new to act on\" alert now also go as alerts on phones that turned alerts on, and are kept as Messages in My PG. Rent reminders and announcements no longer stop when WhatsApp is not connected: they still go as alerts. WhatsApp sends are unchanged where WhatsApp works." },
  { date: "2026-11-25", change: "changed", text: "Something new to act on: a current tenant who filled the form and holds a My PG link (not yet confirmed) can also report a problem from it; the caretakers or owner get the same message, which says who it is from." },
  { date: "2026-11-25", change: "changed", text: "Welcome: when the manager adds current tenants in bulk or from an Excel register match (Tenants, Onboard current tenants), each of them gets the Welcome message with their My PG link. The screen says so before adding." },
  { date: "2026-11-25", change: "added", text: "New sign-ups: the admin gets a WhatsApp message when someone creates an account, which waits for approval in Admin, Approvals." },
  { date: "2026-11-25", change: "changed", text: "Replies to owner and caretaker messages come faster: \"typing…\" and the read ticks show at once (not a message), and a typed expense with a clear category word like \"groceries 1500\" gets its question straight away instead of waiting for the reader." },
  { date: "2026-11-25", change: "changed", text: "Expenses sent on WhatsApp (a bill photo or a typed message like \"groceries 1500\"): the category is now understood from the words (plurals, spelling mistakes, Kannada, Telugu and Hindi words), shown in the question, and can be changed with a Change category button and a list. Before, a typed expense was saved as Other." },
  { date: "2026-11-20", change: "removed", text: "Payments on WhatsApp: a tenant's payment screenshot is no longer read or recorded. They are pointed to My PG." },
  { date: "2026-11-20", change: "added", text: "Payments waiting for the bank check: a reminder every 3 days to the owner and the accountant." },
  { date: "2026-11-20", change: "changed", text: "Early leave: accepting a tenant's request after the notice days were raised sends no alert. A change applies to whoever asks to move out after it." },
  { date: "2026-11-20", change: "added", text: "Not received: the tenant is told when the owner taps ✗ Not received." },
  { date: "2026-11-20", change: "changed", text: "Payment not accepted messages (not found, short, not received) now suggest talking to the manager, with the number." },
  { date: "2026-11-19", change: "added", text: "Rent agreement changed: staying tenants are told, with a link to My PG. Nothing is asked of them." },
  { date: "2026-11-19", change: "added", text: "A tenant allowed to leave early: the owner is told, with the reason." },
  { date: "2026-11-18", change: "added", text: "Welcome message sent automatically when a tenant is added." },
  { date: "2026-11-18", change: "added", text: "Owner nudges: cash held 3+ days, cash book not closed, last month in numbers, electricity bills, leads to call back." },
  { date: "2026-11-18", change: "added", text: "Move-out reminder 2 days before, and a bed coming free (to open leads)." },
];

export const WA_GROUPS: WaGroup[] = ["leads", "owner", "staff", "replies"];
