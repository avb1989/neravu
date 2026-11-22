
## After chunk 2 (accessibility and a lighter Today)
Measured the same way, at 360 px wide, against the demo data.

| Measure | Before | After |
|---|---|---|
| Tappable items on Today | 139 | 97 |
| Targets under 40 px high on Today | 40 | 1 ("Task history" link) |
| Automated findings on Home, Today, Tenants, Add tenant | 1 serious | 0 |
| Automated findings on My PG | 1 serious, 2 moderate | 1 moderate (header outside the main area) |

Correction to the first run: the category links on Expenses are not a problem. They only look 21 px high because the whole row is the tap area.

What changed: every task now shows one main action and a More button (Paid cash, Paid by UPI and "I cannot do this" live inside it). Small buttons are 44 px high on phones. Back links are 44 px high. The progress bar and the language button have names. The Tenants search has a label. My PG has a main area.

## After chunks 3 to 5 (speed, structure, forms) and a text size check
- **Speed (live site, slow phone and network simulated):** every main screen shows its content in about 0.7 to 0.85 s. Expenses no longer downloads the add-expense form until it is opened.
- **More screen:** 18 tiles sorted under three headings (Every day, Money, Your PG and help). Home was already different for owner and caretaker.
- **Add tenant:** the tenant's own form link is behind one button, optional fields say "Optional", and a half-filled form is kept on the phone for a day.
- **Automated check (WCAG A and AA, owner account, 13 screens, normal and large text):** 0 findings. No sideways scrolling on Home, Tenants, Payments, Add tenant and More at about 200 % zoom with large text on.
- **Not measured:** real phones in India, screen readers, and native-reader review of Kannada, Telugu and Hindi.
