# Neravu: User personas and behavioural research

Project knowledge. Every product, UX, permission, notification and onboarding decision should be checked against this.
Source: the user's persona research for an independently owned, family-run PG in Bengaluru. Personas are behavioural
hypotheses, not measurements; validate with real users (see the last section).

## Reference business

- A regular owner or family run PG, not a co-living chain. About 60 beds, 52 occupied, about ₹9,000 average rent, one building, 7–10 staff.
- Services: single, double and triple sharing; three meals; housekeeping; Wi-Fi, power, water; security and visitors; maintenance; laundry through vendors; UPI rent.
- Runs on WhatsApp groups and chats, phone calls, UPI and bank apps, paper registers, Excel, verbal instructions, photos and screenshots as evidence.
- The owner is often not on site, and the lack of one system causes the gaps.
- Small PGs give one person several jobs (caretaker who is also the guard, owner who is also the accountant). One person, one account, several roles.

## Scales used

- Education E1 (none/primary) to E6 (postgraduate/professional).
- Analytical A1 (follows instructions) to A5 (strong quantitative or strategic).
- Digital D1 (very limited) to D5 (highly proficient).
- Adaptability T1 (needs repeated training) to T5 (explores advanced features alone).
- Four kinds of intelligence: commercial (owner, co-owner), analytical (accountant, manager), operational (caretaker, manager), practical/technical (technician, cook, housekeeping). Do not infer ability from qualifications.

## The 15 personas

| # | Persona | Education | Analytical | Digital | Adapt. | What they need |
|---|---|---|---|---|---|---|
| 1 | Owner (Ramesh, 48) | E2–E5 | A3–A4 | D3 | T2–T3 | Answers first, data second: billed, collected, outstanding, who has not paid, vacant beds, expenses, open complaints, what needs my approval |
| 2 | Family co-owner (Lakshmi, 44) | E2–E5 | A3 | D3 | T3 | Delegated admin: tenant directory, rent and deposits, expense entry, grocery tracking, communication history, reminders |
| 3 | Property manager (Prakash, 32) | E4–E5 | A4 | D4 | T4 | Operations dashboard, room and bed inventory, admission and exit, complaint assignment, staff tasks, escalation, audit trail. Operational control, not unrestricted financial authority |
| 4 | Caretaker / warden (Manjunath, 42) | E1–E3 | A2–A3 | D2–D3 | T2–T3 | Very simple home screen, today's tasks, new complaints, room lookup, photo and voice reporting, one-tap status, WhatsApp. No long forms, no typing |
| 5 | Accountant (Suresh, 36) | E5–E6 | A5 | D4–D5 | T4 | Ledger, UTR matching, bank reconciliation, deposit liability register, expenses, adjustments, exports, audit trail. Never trade precision for simplicity |
| 6 | Cook / kitchen lead | E1–E3 | A2–A3 | D2 | T2 | Daily menu, grocery request, kitchen checklist, food complaints, optional meal count. Large visuals, local language |
| 7 | Kitchen helper | E1–E3 | A2 | D2–D3 | T3 | Checklist and attendance, supervised by the cook |
| 8 | Housekeeping | E1–E3 | A2 | D1–D2 | T2 | Room-wise cleaning schedule, done buttons, issue reporting. Visual, minimal text |
| 9 | Security guard | E2–E3 | A2–A3 | D2–D3 | T2–T3 | Resident lookup, visitor and delivery entry, emergency contacts, incident report. Limited personal data |
| 10 | Maintenance technician / fixer (external) | E2–E4 | A3–A4 | D3 | T3–T4 | WhatsApp only. Never uses the portal and needs no account or web link. The manager or caretaker works the portal and relays between fixer and tenant |
| 11 | Laundry vendor | E2–E3 | A2–A3 | D3 | T3 | Vendor directory and basic pickup/delivery records only at first |
| 12 | Tenant (four types below) | E3–E6 | A3–A4 | D4–D5 | T3–T5 | Self-service: rent, receipts, payments, complaints, deposit, documents, checkout |
| 13 | Prospective tenant | E4–E6 | A3–A4 | D4–D5 | T4–T5 | Public PG page: price, availability, facilities, enquiry, visit, booking status |
| 14 | Vacating tenant | E5–E6 | A3–A4 | D4–D5 | T4 | Notice, checkout date, inspection, itemised deductions, refund calculation and status, final statement |
| 15 | Parent / guardian | E2–E6 | A2–A4 | D2–D4 | T2–T4 | Emergency contacts, optional consented payment notices, who to call |

Tenant types: new-to-city professional (self-service, receipts, history); budget student (charge breakdown,
electricity, no surprise deductions); privacy and safety conscious (confidential complaints, visit notices, no exposure to other residents, consent);
long-term resident (agreement and rent-revision history, complaint history, room transfer).

## How each group reads information

- Executors (housekeeping, kitchen helper, guard): action list only. "3 pending, 2 done, mark complete."
- Operators (caretaker, manager, vendors): counts and status with filter, search, assign, update.
- Decision makers and finance (owner, co-owner, accountant): totals with drill-down into transactions.
- Customers (tenants): only their own records.
- Channel: owner and co-owner dashboard plus WhatsApp; caretaker and ground staff mobile, voice and WhatsApp; accountant web, Excel, CSV; technician secure link; prospect public page; parent WhatsApp and phone.

## Five experiences on one system, plus a public page

1. Owner Console: business performance, finance, occupancy, approvals, reports.
2. Operations Console: tenants, rooms, tasks, complaints, staff, daily operations.
3. Finance Console: rent, UPI verification, deposits, expenses, financial records.
4. Tenant Portal: rent, payments, receipts, complaints, communication, documents, checkout.
5. External contacts (technicians, fixers, vendors): reached on WhatsApp only. They get no portal, account or web page. The caretaker or manager uses the portal on their behalf: assigns the job, records the fixer's replies, photos and cost, and updates the tenant.
- Public PG Page for prospects.
- Do not build 17 interfaces. One underlying system, permission-based navigation.

## Permissions (starting point)

F full, E edit or create, V view, A approve, L limited or assigned.

| Feature | Owner | Co-owner | Manager | Caretaker | Accountant | Tenant |
|---|---|---|---|---|---|---|
| Business dashboard | F | V/E | L | none | V | none |
| Tenant management | F | E | E | L | V | none |
| Room management | F | E | E | E/L | none | V own |
| Rent records | F | E | V | L | E | V own |
| Payment reconciliation | F/A | V | V | L | E | V own |
| Deposit records | F/A | E/L | V | L | E | V own |
| Expense records | F/A | E | E/L | L | E | none |
| Maintenance tickets | F | V | E | E | V | E own |
| Technician assignment | F/A | none | E | E/L | none | none |
| Staff management | F | E/L | E | L | V | none |
| Reports and exports | F | V | L | none | F | V own |

- Permissions are independent of the interface. Someone who is caretaker and guard gets the combined permissions on one account.
- The caretaker operates the building without needless financial access; the accountant can reconcile every rupee; the tenant manages their own relationship with the PG.

## Cross-persona workflow (example: a maintenance complaint)

Tenant reports (photo or voice) → caretaker verifies → manager assigns the fixer in the portal, and the fixer is messaged on WhatsApp → the fixer replies on WhatsApp (accepts, proof photo, cost) → the caretaker or manager records those updates in the portal and passes them to the tenant (they are the bridge between fixer and tenant; the two do not talk through Neravu) → owner approves cost above the limit → accountant records it → tenant gets the update and confirms. Every task has an owner, every status change is recorded, the right people are told, approvals are traceable.

## Design principles

- Role-aware experience; several roles per user.
- Mobile first for operations.
- Progressive disclosure, summary then detail.
- Local language first (Kannada, Hindi, Telugu, English); simple local wording beats sophisticated English.
- WhatsApp friendly: notifications and secure links.
- Minimal data entry: defaults, dropdowns, voice, photos. No duplicate reporting (do not make staff enter it in Neravu and again on WhatsApp).
- Strong, immutable audit history. Financial precision.
- Privacy by default: scoped access, consent.
- Exception-based alerts only.
- Simple, guided onboarding.

## Behavioural assumptions to validate

- Owner trusts software only when it matches the caretaker; build trust with traceable records, not just dashboards.
- A UPI screenshot is not a bank credit: keep states "submitted", "under verification", "confirmed".
- Verbal approvals (refunds, concessions, repair costs) are normal: record the approver and reason.
- Personal relationships allow flexible arrangements: support documented exceptions, not rigid process.
- Digital skill varies inside one role: support onboarding and help.

## MVP priority

- P0: owner, caretaker/manager, tenant. (Technician: WhatsApp contact only, handled through the caretaker/manager.)
- P1: family co-owner, accountant, vacating tenant, prospective tenant.
- P2: cook, housekeeping, security.
- P3: kitchen helper, laundry vendor, parent/guardian (shared task flows or records, no dedicated interface).

## Validation plan

About 20 participants: 3 owners, 2 co-owners, 2 managers, 3 caretakers, 2 accountants, 2 kitchen/housekeeping, 1 technician, 4 tenants, 1 prospective tenant.
Unaided tasks: find outstanding rent; record a UPI payment; spot a payment discrepancy; check a deposit; raise a complaint with a photo; assign a technician; update status; record a move-out; calculate a refund; produce a monthly rent report.
Measure time, errors, independence, understanding, confidence and preferred alternative.

## Next artefacts

1. Persona-to-feature map (create, view, update, approve, receive for each module).
2. User journeys for owner, caretaker, tenant, accountant and technician, with exceptions.
3. UX complexity and accessibility spec per persona (navigation, terms, language, onboarding).

## How owners think (rule for every insight)

An owner cares about losses and profit, not about hospitality. Every insight the app gives an owner must be a rupee amount, say where it comes from, and say what to do about it. Three kinds: money already leaking, money about to be lost (warn before the line is crossed), and money left on the table.
Example: an appliance repaired again and again. "Spent ₹11,500 on 3 AC repairs. A new one costs about ₹38,000. Plan a replacement before the next big bill." The app finds the appliance from the complaint words and voice note itself; staff and tenants are never asked to pick a type.
Rules: show exceptions only, biggest rupee amount first; say what a figure is based on and mark estimates; never show a number we cannot stand behind (one wrong figure loses the owner's trust); never rank or score people, show the money result instead.
