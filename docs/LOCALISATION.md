# Localisation: how Neravu speaks

Neravu speaks the way people in the city actually talk: **everyday code-mixed language**, not a textbook translation.
Kannada, Telugu and Hindi are written in their own script, **including the everyday English words** (पेमेंट, ಟೆನೆಂಟ್, రిసీట్).
The verbs and connecting words are in the regional language.

| | Kannada | Hindi | Telugu |
|---|---|---|---|
| Payment received | ಪೇಮೆಂಟ್ ಬಂದಿದೆ | पेमेंट आ गया | పేమెంట్ వచ్చింది |
| Rent pending | ರೆಂಟ್ ಬಾಕಿ ಇದೆ | रेंट बाकी है | రెంట్ బాకీ ఉంది |
| Add tenant | ಟೆನೆಂಟ್ ಸೇರಿಸಿ | टेनेंट जोड़ें | టెనెంట్‌ని చేర్చండి |
| Room empty? | ರೂಮ್ ಖಾಲಿ ಇದೆಯಾ? | रूम खाली है क्या? | రూమ్ ఖాళీగా ఉందా? |
| Deposit how much? | ಡೆಪಾಸಿಟ್ ಎಷ್ಟು? | डिपॉज़िट कितना है? | డిపాజిట్ ఎంత? |

## Rules (updated: plain language, read as a whole)
1. **Write the English first, short.** One idea per sentence. Say what happens and what to do next. Avoid clauses that begin with *that, which, whose, whom*. "If the payment is in your bank, the tenant gets a receipt." beats "Tenants whose payment is confirmed receive receipts."
2. **Translate the meaning, never word by word.** Read the whole message, understand who is talking to whom and what they must understand or do, then write it the way a person in that language would say it. A message must be clear enough that nobody needs a phone call to understand it.
3. **Everyday English words stay as everyday words, written in the regional script.** Payment becomes पेमेंट / ಪೇಮೆಂಟ್ / పేమెంట్; tenant becomes टेनेंट / ಟೆನೆಂಟ್ / టెనెంట్; receipt, rent, deposit, room, bed, bank, statement, screenshot, message, WhatsApp, UPI, UTR, PG likewise. Do not replace them with formal words (भुगतान, किराया, ಪಾವತಿ, ಬಾಡಿಗೆ, చెల్లింపు, అద్దె...). Keep amounts, dates, names and `{placeholders}` as they are.
4. Friendly and simple. No literary, government-style or formal wording. Use "you" (आप / ನೀವು / మీరు), and a polite verb.
5. Same word everywhere. Kannada "pay" is `ಪೇಮೆಂಟ್ ಮಾಡಿ`; "pending / dues" is `ಬಾಕಿ` (kn), `बाकी` (hi), `బాకీ` (te).
6. **Every new feature adds all four languages (en, kn, te, hi) in a part file under `src/lib/i18n/parts/`.** No English written straight into a page, placeholder, `aria-label`, `alt` or error message.

### How a rewrite is done
`python3 scripts/i18n-patch.py show <part>` lists a part's keys with their English; write a JSON file of `{ "key": {"en","kn","te","hi"} }` and run `python3 scripts/i18n-patch.py apply file.json`. It refuses a patch whose `{placeholders}` differ between languages.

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
