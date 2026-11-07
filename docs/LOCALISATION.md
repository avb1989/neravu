# Localisation: how Neravu speaks

Neravu speaks the way people in the city actually talk: **everyday code-mixed language**, not a textbook translation.
Kannada, Telugu and Hindi are written in their own script. Common business and tech words stay in English
(Latin letters). Everything that connects them (verbs, questions, "is / has / not") is in the regional language.

| | Kannada | Hindi | Telugu |
|---|---|---|---|
| Payment received | Payment ಬಂದಿದೆ | Payment मिल गया | Payment వచ్చింది |
| Rent pending | Rent ಬಾಕಿ ಇದೆ | Rent बाकी है | Rent ఇంకా pending ఉంది |
| Add tenant | Tenant ಸೇರಿಸಿ | Tenant जोड़ें | Tenant ని add చేయండి |
| Room empty? | Room ಖಾಲಿ ಇದೆಯಾ? | Room खाली है क्या? | Room ఖాళీగా ఉందా? |
| Deposit how much? | Deposit ಎಷ್ಟು? | Deposit कितना है? | Deposit ఎంత? |

## Rules
1. Keep these in English: **Payment, Rent, Tenant, Room, Deposit, Maintenance, Booking, Dashboard, Settings, Report, Receipt, Cash, Reminder**, plus Bill, UPI, WhatsApp, PG, caretaker, QR.
2. Translate the connecting words and verbs. Never force pure vocabulary where people use English.
3. Friendly and simple. No literary, government-style or formal wording.
4. Same word everywhere (use the glossary above and in `src/lib/i18n/glossary.test.ts`).
5. Kannada "pay" is `Pay ಮಾಡ…`; "pending / dues" is `ಬಾಕಿ` (kn), `बाकी` (hi), `pending` (te).
6. **Every new feature adds all four languages (en, kn, te, hi) in a part file under `src/lib/i18n/parts/`.** No English written straight into a page, placeholder, `aria-label`, `alt` or error message.

## How it is enforced (all in `npm test`)
- `i18n.test.ts`: every key has all four languages, with identical `{placeholders}`.
- `glossary.test.ts`: fails if a pure-vocabulary word for a core term (e.g. ಬಾಡಿಗೆದಾರ, किराया, చెల్లింపు) comes back.
- `hardcoded.test.ts`: fails if English is written into `placeholder`, `aria-label`, `alt` or `title` attributes.
- `scripts/mixify.py`: the one-off rewrite that moved the existing 1,900 strings to this style. Add a word to its tables to apply a new glossary term everywhere.

## Coverage checklist
| Area | Status |
|---|---|
| All screens, forms, sheets, buttons, tiles, empty states, table headers | via `t()`; 1,900+ keys x 4 languages |
| Validation / error messages, toasts (server actions) | via `t()` (enquiry errors fixed in this change) |
| Placeholders, `aria-label`, `alt` | via `t()`; guarded by `hardcoded.test.ts` |
| WhatsApp bot, reminders, receipts, care messages, nightly report | via `t()` in the owner's / tenant's language |
| Money view (dashboard tiles, drill-downs) | `parts/money.ts` |
| **Intentionally English** | WhatsApp set-up check page (founder-only diagnostics), privacy policy (legal text, needs a lawyer + native review), PDF pitch report (font support) |

## Native-speaker review
The rewrite is rule-based and keeps the existing sentences. A native speaker per language should read the screens once
(especially Kannada case endings like `Tenant ಅನ್ನು`, and singular vs plural `Tenant` / `Tenants`) and send back fixes. Fix text
in the part files; the tests keep the glossary from drifting.
