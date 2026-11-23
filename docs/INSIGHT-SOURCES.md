# Where PG Tips get their outside facts (for us, never shown to owners)

Owners see the fact, what it means for their PG, and what to do. They never see where it came from: the sources are our own choice and can change without anyone noticing. This page is for the team only. Do not put a source name in a message, a screen, a share text or a test fixture that ships.

Rules for any outside fact:
- Use a public source that needs no personal data. Send only a city name or rounded coordinates, never anything about the owner or a tenant.
- If the source cannot be reached, the tip does not appear. Never show a stale or invented number.
- "How sure" says what kind of fact it is ("the weather forecast", "a yearly pattern, not a promise"), not the source.
- A number we cannot check against its source is not shown.

## In use
| Tip | Source | How it is used | Notes |
|---|---|---|---|
| Heat is coming and the PG has ACs | Open-Meteo forecast (free, no key) | Next 7 days for the PG's city; heat at 34°C and above (override with env `TIPS_HEAT_C` when testing) | City name to coordinates through Open-Meteo's own geocoder, rounded to 0.1°. Cached 6 hours. Forecasts past 3 days count as "partly a guess". |
| Heavy rain is coming | Same | 20 mm or more on any of the next 3 days | Tied to leak complaints in the last 12 months, if any. |
| Student and job-joining season | Our own calendar knowledge | March to May, when beds are empty, counts the weeks to June | A yearly pattern, shown as "not a promise". Replace it with the owner network's own move-in history once enough owners are using the app. |

## Wanted, not built yet
| Tip | Source | What is blocking it |
|---|---|---|
| Groceries: what you paid against the daily market price | Government daily mandi prices (Agmarknet, through data.gov.in) | Needs a free data.gov.in API key (set as an environment variable). Not reachable from the build sandbox, so it cannot be tested here. Wholesale only: retail adds a margin, so say "estimate". |
| Cooking gas | Oil company's published commercial cylinder price | No stable machine-readable feed found; do not scrape. |
| Electricity tariff and category | State electricity regulator tariff order | Changes by order; needs a manually checked table with a date. |
| Rents in the area | Only the owner network's own anonymised rents, shown only when at least 5 owners contribute | Needs more owners. Never scraped from listing sites. |

## Example cards while a source is missing
Until a source is connected, PG Tips shows a marked example for each one that is wanted but blocked: groceries against the market price, cooking gas, the electricity rate and rents nearby. Each example has made-up numbers and a dashed frame saying "API NEEDED · sample numbers, not your data". They sit after the real tips, and the WhatsApp button is switched off so a made-up number can never be forwarded. They show only while `TESTING_PHASE` in `src/lib/testing.ts` is true, so they disappear for real owners when it is set to false. When a source is connected, replace its example in `sampleOutsideTips()` (src/lib/tips-outside.ts) with a real rule.
