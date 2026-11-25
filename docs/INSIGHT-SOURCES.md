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
Until a source is connected, PG Tips shows an example for each one that is wanted but blocked: groceries against the market price, cooking gas, the electricity rate and rents nearby. Each example has made-up numbers but looks like any other card, so owners can feel the product (the groceries ones, onion and tur dal, use today's real wholesale price when the key is set, else 44 and 118 a kg). They sit after the real tips. They show only while `TESTING_PHASE` in `src/lib/testing.ts` is true, so they disappear for real owners when it is set to false. When a source is connected, replace its example in `sampleOutsideTips()` (src/lib/tips-outside.ts) with a real rule.

## Groceries against the market price (built)
Source: the government's daily market (mandi) prices on the open data portal, resource `9ef84268-d588-465a-a308-a864a43d0070`. Needs the environment variable `DATA_GOV_IN_KEY` (an owner key from the portal; never the shared sample key). `DATA_GOV_IN_URL` can point somewhere else for testing. When the key is set, the groceries example card disappears and the real rule runs; without the key the example stays (testing phase).

How it works (src/lib/mandi.ts, mandi-server.ts; all of it hidden from owners):
- Prices are per quintal; divided by 100 for a kilo. Onion, tomato and potato for now (the portal spells them `Onion`, `Tomato`, `Potato`; confirm any new vegetable's spelling on the portal first).
- The portal has data errors (an onion at 0.12 a quintal, another at 125). Prices outside a plausible band per vegetable are dropped, then any far from the middle of the rest. At least 3 markets must agree, or there is no number. A state with too few prices borrows nearby states' (src/lib/mandi-server.ts `NEAR`), marked "nearby states" in How sure.
- The wholesale price is not what a PG pays. A fair shop price is estimated: wholesale x (1 + transport and handling) x (1 + shop margin) / (1 - share that spoils). Per vegetable: onion 8% / 12 to 25% / 5%; tomato 8% / 15 to 30% / 12%; potato 7% / 12 to 22% / 4%. These are our assumptions, not measured; adjust them when we learn real shop prices. The card shows both the wholesale price and the fair shop range, never the sum.
- What the PG pays per kg comes from its own bill lines (amount / quantity) over the last 60 days, at least 5 kg. The bill does not store a unit, so a line is only trusted if the sum works as a kilo price. The tip appears only when the PG pays more than 10% over the top of the fair range, and the saving is at least ₹300 a month (saving counted against the top of the range, so it is a floor).
- The state comes from the city of the PG with most tenants, through the same free lookup used for weather.
