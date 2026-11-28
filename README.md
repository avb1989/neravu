# Neravu

Neravu is a PG (paying guest) and hostel management web app for **owners**. It keeps properties,
rooms, beds, tenants, rent, dues and expenses in one place, so month-end is a glance rather than a
hunt through notebooks and chats.

> Owner-side only for now. There is no tenant-facing app yet.

## What owners can do

| Area | Features |
| --- | --- |
| **Properties, rooms, beds** | Add multiple PGs; add rooms with a sharing type (1 to 8 beds) and per-bed rent; beds are created automatically. Bed map shows occupied, on-notice and vacant beds, with dues per bed. Resize, edit or delete rooms safely (occupied beds are protected). |
| **Tenant onboarding** | Assign a tenant to a vacant bed with contact details, ID proof (KYC) number, emergency contact, occupation, rent, rent due day and security deposit. Optionally record the amount collected at move-in. |
| **Automatic rent billing** | Rent is raised automatically each month: the first month on the move-in date, then on the tenant's due day (1 to 28). No cron job; dues are brought up to date whenever the owner opens the app. |
| **Payments and receipts** | Record UPI, cash, bank, card or other payments with a reference number. Payments are applied to the oldest dues first. Printable receipt for every payment. |
| **Dues tracking** | Per-tenant statement with a running balance, pending amount, "pending since" date and days overdue. Extra charges (electricity, maintenance, other) and rent waivers. |
| **Reminders** | One-tap WhatsApp reminder (click-to-chat link with a pre-filled, polite message including the amount and since-when). |
| **Notice and move-out** | Record notice with an expected move-out date, withdraw notice, move out (frees the bed and stops billing), shift a tenant to another bed, and record a deposit refund. |
| **Expenses** | Log expenses by category (groceries, salaries, electricity, etc.) per property or as general overhead, with a monthly category breakdown. |
| **Dashboard** | Occupancy, pending dues, this month's collections and expenses, a "dues to collect" list with remind/collect actions, rent due this week, upcoming move-outs and occupancy by property. |
| **Reports** | Monthly billed vs collected vs expenses vs net, by property; a six-month collections and expenses trend; dues export to CSV. |
| **Add many rooms at once** | On a property, describe your numbering instead of typing rooms one by one: pick a style (101/201, G1/11, 1-2-3, A-101, A1/B1) and set floors and rooms per floor, or type or paste a list with ranges (`101-110, 201-210, G1, Rose`) or rows copied from Excel with beds and rent. Every row is previewed and editable, clashes are flagged, and up to 300 rooms with their beds are created in one go. |
| **Electricity bills** | Enter each room's bill (a total, or meter readings x rate) and Neravu splits it by the days each person stayed, to the rupee. Preview the shares, add them to tenants' dues in one tap, and undo if you made a mistake. |
| **Caretaker access** | Give a caretaker or manager their own sign-in (mobile number + password). They can record payments, log complaints, follow up leads and send reminders, and every payment carries their name. They cannot see profit, expenses, reports, settings or ID details, and cannot delete anything. Switch one off and they are signed out at once. |
| **Download your data** | Tenants, payments, rent and charges, expenses, rooms, leads and complaints as spreadsheets (Kannada, Telugu and Hindi show correctly in Excel), plus a full JSON backup. Passwords and keys are never included. |
| **Automatic reminders** | Turn on once; WhatsApp messages then go out by themselves a chosen number of days before rent is due and repeat when it is overdue, in each tenant's own language, with the pay link. Nobody is messaged twice in a day, anyone who says they have paid is left alone, and it stops after 4 overdue messages for one month. See exactly who would get a message today and a log of everything sent. Needs WhatsApp to be connected (below). |
| **How tenants pay you** | Each owner picks one in Settings: **I collect it myself** (no pay links), **Direct to my UPI ID** (free; you confirm each payment), or **Razorpay** (optional, automatic). With Razorpay a tenant pays online and the payment is recorded and receipted for you with no typing. Each owner uses their own Razorpay account, so the money goes straight to them and never through Neravu. Keys are stored encrypted. |
| **Scan a bill** | Take a photo of a bill in Expenses. The shop, date, category and each item are filled in and the total adds up by itself. You check, fix anything, and save. Works with printed or handwritten bills in English, Kannada, Telugu or Hindi. Items are kept with each expense. The photo is read, then thrown away: Neravu does not store it. |
| **Account safety** | Forgot-password by email (1-hour one-time link), email verification, a reset signs out other sessions, and login attempts are rate limited. Links are stored hashed. |
| **English, Kannada, Telugu and Hindi** | Switch the whole app (menus, forms, messages) with one tap. WhatsApp reminders and the tenant pay page go out in each tenant's own language. Remembered on your account across devices. Translations should be reviewed by a native speaker. |
| **Made for everyone** | Big picture buttons on the home screen, a "More" screen of large tiles, one-tap "Paid cash / Paid UPI" for dues, voice typing for notes (Chrome), a large-text switch, a plain-language Help page, and install-to-home-screen. |
| **Complaints** | Write down tenant problems (by voice or typing) and mark them open, being fixed or fixed. |
| **Online pay links (UPI)** | Add your UPI ID in Settings. Every tenant gets a private pay link (`/pay/...`) showing what they owe, a "Pay with UPI app" button and a QR code. Money goes straight to your UPI ID. Tenants tap "I've paid" or send the payment screenshot, and you confirm it with one tap. |
| **Confirm tenant payments** | Every payment a tenant sent that you have not checked yet shows under "Payments to confirm" on Today and in Payments (the "Waiting to confirm" filter), on phone and laptop. One tap on **Received** confirms it and sends the receipt; **Not received** takes it off so the amount is back on the tenant's dues (the screenshot is kept, marked rejected, so it cannot be sent again). |
| **Attachments in a popup** | Payment screenshots, ID photos and PDFs, bill photos and refund proofs open in a popup over the page, never a new tab. The cross at the top right, a tap outside, Esc or the phone's Back button closes it and you are back where you were. |
| **Remind overdue** | One queue of everyone with pending dues, sorted by how late they are, with a WhatsApp button for each (pay link included) and a "reminded on" marker. |
| **Leads and enquiry QR** | Print a QR poster per property. Scanning it opens a public enquiry form and the lead lands in your Leads list. Track status (new, contacted, visit, won, lost) and follow-up dates, add leads by hand, one-tap WhatsApp. |
| **Rent agreement** | A printable agreement for each tenant, filled in from their details (rent, deposit, due day, bed, ID). It is a standard template, not legal advice. |

The feature set is benchmarked against the owner side of popular Indian PG apps (such as RentOk),
but the product, design and branding are Neravu's own.

## Tech stack

- **[Next.js 16](https://nextjs.org/)** (App Router, React Server Components, Server Actions) with **React 19** and **TypeScript**
- **[Prisma 7](https://www.prisma.io/)** ORM with **PostgreSQL** (via the `@prisma/adapter-pg` driver adapter), so it runs the same locally and on Vercel
- **[Tailwind CSS 4](https://tailwindcss.com/)** for styling (brand tokens in `src/app/globals.css`)
- **Auth:** email and password (bcrypt hashes) with a signed, HTTP-only JWT session cookie (`jose`)
- **Validation:** `zod` and small form helpers
- **Tests:** `vitest` for the billing and ledger logic

### Project layout

```
prisma/
  schema.prisma        Data model (Owner, Property, Room, Bed, Tenant, Charge, Payment, Expense)
  migrations/          SQL migrations
  seed.ts              Demo data
src/
  app/
    (auth)/            Login and signup
    (app)/             Signed-in owner area: dashboard, properties, tenants, payments, expenses, reports
    actions/           Server actions (all scoped to the signed-in owner)
  components/          UI building blocks
  lib/
    billing.ts         Pure rent-period and ledger logic (unit tested)
    ledger.ts          Keeps rent charges current and computes tenant balances
    auth.ts, db.ts     Session and database clients
```

### How dues work

- Every amount a tenant owes is a **charge** (`RENT`, `DEPOSIT`, `ELECTRICITY`, `MAINTENANCE`, `OTHER`).
- Every amount received is a **payment** (refunds are stored as negative payments).
- Outstanding = charges that have fallen due minus payments. Payments are applied oldest first,
  which gives the "pending since" date and days overdue.
- Rent charges are created lazily for every month that has fallen due (`syncRentCharges`), and are
  unique per tenant and month, so they are never duplicated. Waiving a month sets it to zero.

All money is stored as whole rupees. Calendar dates are stored as UTC midnight and "today" is
computed in `APP_TIMEZONE` (default `Asia/Kolkata`).

## Getting started

Requirements: **Node.js 20.19+** (22 LTS recommended), npm, and a **PostgreSQL** database
(a free [Neon](https://neon.tech) database works well, or a local Postgres).

```bash
git clone https://github.com/ajkirat/neravu.git
cd neravu
cp .env.example .env          # set DATABASE_URL and a long random AUTH_SECRET
npm install                   # also generates the Prisma client
bash scripts/test-db.sh       # an EMPTY local database: tables + demo data (see the note below)
npm run dev
```

> `prisma migrate deploy` only brings an existing database up to date; it cannot build an empty one from nothing, because the oldest migrations assume tables made another way. Use `scripts/test-db.sh` for a new local or preview database. Production already has the right history, so deploys keep using `migrate deploy`.

Open http://localhost:3000. Owners and caretakers sign in on the same page with **mobile number, name
and password** (all three required; the first name is enough). With demo data loaded, log in as the owner
with **9876500000 / Lakshmi / demo1234**, or as the caretaker with **9000012345 / Ramesh / ramesh123**,
or create your own owner account.

### Environment variables

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string, e.g. `postgresql://user:pass@host:5432/neravu` |
| `DATABASE_URL_UNPOOLED` | Optional. Direct (non-pooled) connection used only for migrations. Vercel + Neon sets it automatically. |
| `AUTH_SECRET` | Secret used to sign session cookies. Required in production. Generate with `openssl rand -base64 32`. |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional. Turns on password-reset and email-verification emails via [Resend](https://resend.com) (free tier). `EMAIL_FROM` looks like `Neravu <noreply@yourdomain.com>` on a domain you verified in Resend. Without them the app works, and the forgot-password page says email is not set up. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Optional. Alerts on phones (web push) work without any setup: Neravu makes its own pair of keys the first time and keeps it in the database (table `AppKey`). Set these only to bring your own pair (they win over the saved one). `VAPID_SUBJECT` is a contact like `mailto:hello@yourdomain.com`. |
| `ANTHROPIC_API_KEY` | Optional. Turns on **bill scanning** in Expenses (Claude reads the photo). Get a key at console.anthropic.com. Each scan has a small cost on your Anthropic account. Without it, the Scan button is disabled and manual entry works as before. `ANTHROPIC_MODEL` can override the default model. |
| `ENCRYPTION_KEY` | Optional. Encrypts saved third-party keys (Razorpay). Defaults to `AUTH_SECRET`. **If you change it, saved Razorpay keys stop working and must be entered again.** |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Optional. Connects the WhatsApp Business number so owners and caretakers can send bills to Neravu and get alerts and daily care messages on WhatsApp (see *WhatsApp* below). Nothing is sent to tenants on WhatsApp. |
| `WHATSAPP_APP_SECRET` / `WHATSAPP_VERIFY_TOKEN` | Needed for **bills over WhatsApp** (incoming messages). The app secret is in Meta → your app → Settings → Basic; the verify token is any random string you also type into Meta's webhook form. Without the app secret, incoming messages are refused. |
| `WHATSAPP_WABA_ID` | Optional. Your WhatsApp Business Account ID (Meta → WhatsApp → API Setup). Lets the WhatsApp check see, and fix, whether the account is linked to the app so incoming messages are delivered. Needed when the token does not name the account itself. |
| `WHATSAPP_DISPLAY_NUMBER` | Optional. The business number shown in the app ("send bills to +91 81510 01948"), e.g. `918151001948`. |
| `DEMO_OWNER_EMAILS` | Optional. Comma-separated emails of demo accounts that may wipe and refill themselves with sample data from Settings (default `demo@neravu.app`). Never put a real owner here. |
| `INBOUND_EMAIL_DOMAIN` / `INBOUND_EMAIL_SECRET` | Optional. Turn on **automatic payment confirmation from bank alert emails** (see *Confirming rent payments* below). The domain is the one whose email you route to Neravu (e.g. `in.yourdomain.com`); the secret is any long random string shared with the email worker. |
| `BANK_EMAIL_DOMAINS` | Optional. Extra bank email domains to accept, comma-separated, if an owner's bank is not in the built-in list. |
| `CRON_SECRET` | Required for the daily reminder job. Any long random string; Vercel sends it to the job automatically. Without it the job refuses to run. |
| `APP_URL` | Optional. Public address used in links sent to tenants, e.g. `https://neravu.example.com`. Detected from the request when unset. |
| `APP_TIMEZONE` | Optional. Timezone used for "today" when billing rent. Defaults to `Asia/Kolkata`. |

### Announcements to tenants

Owners open **Announcements** in the portal, choose a ready announcement (water, power, pest control, tank cleaning, general notice or custom message), select all properties or one property, preview it and send to up to 200 active tenants in one action. It goes out as an alert on the tenant's phone (if they turned alerts on), by email (if they gave one) and as a Notice in My PG. **Nothing goes to tenants on WhatsApp.**

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run vercel-build` | What Vercel runs: apply migrations, then build |
| `npm test` | Run unit tests |
| `npm run lint` | Type-check the project |
| `npm run db:migrate` | Create and apply a migration after changing `schema.prisma` |
| `npm run db:seed` | Load demo data (replaces the demo owner only) |
| `npm run db:reset` | Wipe the database and reseed |

## Automatic reminders and tenant messages

Everything Neravu tells a tenant (welcome, rent reminders, receipts, payment not found or not received, refund paid, move-out reminder, agreement changed, repair updates, announcements) goes as an **alert on their phone** (if they turned alerts on), **by email** (if they gave one) and is kept in **My PG**. **Nothing is sent to tenants on WhatsApp**, so no tenant message templates are needed in Meta. The portal buttons (Remind, Send bill, Send welcome, Send receipt, Send move-out account) work the same way: they go by alert, email and My PG, and say who they reached. Links meant for groups or new people (Join link, referral link) open the person's own email app instead. WhatsApp buttons that remain are for one person at a time: fixers and vendors, leads, people joining, and chatting with the manager from My PG. Owners switch rent reminders on in **Auto reminders**. The daily job (`vercel.json`, 09:00 IST) needs `CRON_SECRET`.

## WhatsApp (owners, caretakers and staff)

WhatsApp is used by owners and caretakers only: sending bills and expenses to the Neravu number, daily care messages, and alerts to the owner. Connect one WhatsApp Business account once in Meta's WhatsApp Cloud API, then set `WHATSAPP_TOKEN` (a permanent System User token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WABA_ID`, `WHATSAPP_APP_SECRET` and `WHATSAPP_VERIFY_TOKEN` in Vercel and redeploy. Point the Meta webhook at `/api/webhooks/whatsapp` and subscribe to `messages`. Replies inside 24 hours need no template. Daily care messages to caretakers use the care templates described under *Maintenance and the care log*. **Admin → WhatsApp** lists every WhatsApp message Neravu sends.

### Adding rooms

On a property, **Add many rooms at once** has three ways to describe the rooms: a numbering pattern, a typed or pasted list, or an **Excel file** (columns Room, Floor, Beds, Rent per bed, and optionally Gender; the first row is the heading). The file is only read: the rooms show in a table to check and edit, and nothing is saved until the owner taps Add. Up to 300 rooms in one go; rooms that already exist are flagged.

### What a tenant pays on joining (advance and refundable part)

Each property can hold the **advance** a tenant pays on joining and the **refundable part** of it (Property, Details). The Excel file for **Add many rooms** can carry them too (rows such as "Advance 4000", "Refundable 2000" and "Area JP Nagar" on any sheet): after reading the file the form shows them to check and saves them with the rooms. On the link for **people who already live here** the rent (the room's rent) and the deposit (the refundable part, else the advance) are shown, filled in from the PG's register, and cannot be typed or changed by the tenant; the server ignores anything sent for them. The manager still checks the whole form and can correct the figures when adding the person. When adding a tenant by hand, the deposit box starts with the property's figure.

### Different UPI IDs for different properties

When properties pay into different bank accounts, the owner opens a property's **Details** and picks **Its own UPI ID** (or its own QR, when payment is by QR). Properties with none of their own use the main UPI ID from Settings. The tenant's pay page, the payment screenshot check, the pay links in reminders and the "pay to" line in emails follow the tenant's property. Only the owner can change it. The mode (UPI ID, QR, Razorpay, none) and Razorpay stay one for the whole owner.

On **Payments, Bank check**, a list of properties appears (only when some property has its own UPI ID). Tick the properties whose rent goes to the account the statement is from: only their payments are checked and the rest stay waiting. If most of what was judged is missing from the statement, nothing is changed and no tenant is told until the owner confirms it is the right statement.

## Confirming rent payments

Only three things ever mark rent as paid; nothing a tenant sends (screenshot, UTR, "I've paid") counts by itself.

- **B – recorded by the person who saw it.** Cash or UPI paid at the desk, recorded by the owner or a caretaker. Always on.
- **A – the owner checks and taps OK** (default). The tenant pays from their My PG link: the UPI app opens with an exact amount (e.g. ₹8,500.**37** – the paise are unique per tenant) and a note. The tenant taps "I've paid" (optionally with the UTR); reminders stop; the owner sees it in the **Today** list, finds that exact amount in their UPI app and taps ✓ Received (or ✗ Not received). The receipt goes out automatically.
- **C – automatic from bank alert emails.** The owner forwards their bank's credit alerts to a private Neravu address once (a Gmail filter). Neravu checks the email's DKIM signature belongs to a known bank, that the alert is for the owner's account (last 4 digits), and that the paise match exactly one tenant – then records the payment and sends the receipt. Anything it cannot match appears in **Today** as "₹X came into your bank – whose is it?".
- With **Razorpay** connected, payments are confirmed by Razorpay's signed webhook and the unverifiable paths (direct UPI, "I've paid") are hidden.

The owner picks A or C in **Settings → How rent payments are confirmed**.

Setting up C (once, by whoever runs Neravu):
1. Use a domain (or sub-domain) on Cloudflare and turn on **Email Routing**.
2. Create an **Email Worker** from `docs/bank-email-worker.js`, set its variables `NERAVU_URL` and `INBOUND_EMAIL_SECRET`, and route `pay-*@<domain>` (or catch-all) to it.
3. In Vercel set `INBOUND_EMAIL_DOMAIN=<domain>` and the same `INBOUND_EMAIL_SECRET`, then redeploy.
4. Each owner then sees their own `pay-<code>@<domain>` address and the Gmail steps in Settings. Gmail's forwarding confirmation link shows up on that page automatically.

## Bills over WhatsApp

A caretaker (or the owner) sends a photo of a bill to the business number. (Photos of work, service bills, tags and broken things go to the care log instead; see *Maintenance and the care log*.) Neravu reads it and replies *"Is this an expense? ₹1,200 · Groceries · Sri Ganesh Stores"* with **Yes / No** buttons. On *Yes* the expense, its items and the bill photo are saved under Expenses. Nothing else is needed in the app.

- The sender is recognised by their mobile number: a caretaker added on the **Caretakers** page, or the owner's mobile in **Settings**. Unknown numbers get a polite "ask your owner" reply.
- Typed answers work too: yes / haan / ಹೌದು / అవును, no / illa / ಇಲ್ಲ / వద్దు.
- Needs `ANTHROPIC_API_KEY` (bill reading) and the WhatsApp variables above.

Setup, once:
1. In Meta for Developers → your app → WhatsApp → Configuration → **Webhook**: callback URL `https://<your-app>/api/webhooks/whatsapp`, verify token = `WHATSAPP_VERIFY_TOKEN`. Click *Verify and save*.
2. Subscribe the webhook to the **messages** field.
3. Add `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_DISPLAY_NUMBER` in Vercel and redeploy.

Note: a number connected to the Cloud API cannot be used in the normal WhatsApp Business phone app at the same time (unless Meta's coexistence option is enabled for it). Until WhatsApp is connected, the switch stays off and the manual WhatsApp buttons keep working.

## Maintenance and the care log

Everything done to look after the PG lands in **Maintenance → Care log**, with the photo, the time Neravu received it and who did it, whether it came in on WhatsApp or through **Add photo** in the app.

- A photo or message is read and given a best guess: **housekeeping**, **a service** (RO, tank, pest control…), **expense only**, **something broken** or an **equipment date** (warranty / AMC / refill tag). The person confirms with one tap or picks another type from a list. Nothing is saved before that tap.
- Saving makes what the type implies: the expense (with the bill), the service history and next date, the new equipment date, or a complaint (and an alert to the owner).
- Proof is kept as **Bill**, **Photo** or **Tap only**. A caretaker's payment with no bill is chased on the next 2 mornings, then shown to the owner ("OK without bill"). A bill sent later attaches to the same entry. A photo already used before is flagged.
- The owner can **Change type** of any entry; the expense, service history and dates from the old type are undone.
- Daily WhatsApp messages (`vercel.json`): a morning list of jobs to caretakers (~8 AM, with late services, bills still needed and the owner's thanks), one reminder at ~6 PM if jobs are left, and the owner's **care report** at ~8 PM (skipped on quiet days). The owner is alerted when something is broken, when a service is 3 days late, or when a daily checklist is missed 3 days in a row. Each can be switched off on the Care log tab.

Templates (Utility, en + kn + te + hi; English is used if a language is missing). Normal messages are sent instead whenever the person has written to the number in the last 24 hours.
- `care_jobs`, **3 variables** and **2 quick reply buttons** (*Start housekeeping*, *Message vendors*): `Hello {{1}}, jobs at {{2}}: {{3}}`
- `care_report`, **2 variables** and **3 quick reply buttons** (*Thank them*, *OK no-bill items*, *See care log*): `{{1}}: {{2}}`
- `care_alert`, **2 variables**, no buttons: `Alert for {{1}}: {{2}}`

Names can be changed with `WHATSAPP_TEMPLATE_CARE_JOBS`, `WHATSAPP_TEMPLATE_CARE_REPORT` and `WHATSAPP_TEMPLATE_CARE_ALERT`.

## Deploy on Vercel

1. In Vercel choose **Add New → Project** and import this repository (framework: Next.js is detected).
2. Before the first deploy, open the project's **Storage** tab, create a **Neon** Postgres database and connect it to the project.
   It adds `DATABASE_URL` (and `DATABASE_URL_UNPOOLED`) for you.
3. Under **Settings → Environment Variables** add `AUTH_SECRET` (output of `openssl rand -base64 32`).
4. Deploy. The build runs `prisma migrate deploy` (via `vercel-build`), so tables are created automatically.
5. Optional: load the demo owner into the new database with
   `DATABASE_URL="<your connection string>" npm run db:seed` from your machine.

New migrations are applied automatically on each deploy.

## Roadmap

Ideas for the next iterations:

- Tenant app: self-service payments, receipts, complaints and notices
- Online rent collection (UPI collect / payment links) with automatic reconciliation
- Scheduled reminders over WhatsApp or SMS
- KYC document uploads and digital rental agreements
- Pro-rated first and last month rent, late fees
- Electricity meter readings split per room
- Staff accounts with roles, complaints and maintenance tickets
- Food menu and attendance
