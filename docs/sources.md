# Sources

Where every price in Tramo comes from. All of them are documented APIs used with the person's own
key, entered in Settings and kept on the phone. Nothing is scraped.

| Part | Source | Key | What it gives | Cost |
|---|---|---|---|---|
| Calendar (ranges, flexible, Anywhere) | [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163) (Travelpayouts) | API token from the Travelpayouts profile, after joining the Aviasales program | The cheapest fares Aviasales users found in the last days, per route and month, with dates, airline, stops and duration | Free |
| Exact dates, Check live price | [Duffel](https://duffel.com/docs/api/v2/offer-requests) | `duffel_live_…` access token (`duffel_test_…` returns a test airline) | Live offers from the airlines (NDC and GDS): bookable price, segments, refund conditions | Searching is free up to a high search-to-booking ratio (1500:1); Tramo never books |
| Stays | [LiteAPI](https://docs.liteapi.travel/reference) (Nuitée) | `prod_…` key (`sand_…` returns test hotels) | Hotels near the destination (`/data/hotels`) and their rates for the dates (`/hotels/rates`) | Free account |
| Currency | [Frankfurter](https://frankfurter.dev) | none | The European Central Bank's daily reference rates | Free |
| Airports | [OurAirports](https://ourairports.com/data/) | none (bundled) | Airports with scheduled service and IATA code, plus city codes | Public domain |

## How a search uses them

`src/lib/search.ts` decides, per search:

1. **Exact dates** → Duffel (live). Without a Duffel key, the Aviasales month filtered to that day.
2. **Range or next N months** → one Aviasales request per month that is on sale (three at a time),
   keeping the departures and nights that fit. Without an Aviasales key but with Duffel: six sample
   dates spread over the range, live, with a note saying so.
3. **Anywhere** → Aviasales only (`unique=true`: the cheapest fare per destination).
4. **Flight + stay** → LiteAPI for the 16 cheapest flights with different destinations or dates
   that pass the flight filters; tapping a day in the calendar prices stays for that day.
5. **Stay only** → LiteAPI for up to six check-in dates (Fridays) spread over the range.
6. Everything is converted to the Settings currency with ECB rates; the original amount stays in
   `original` and is shown in the detail.
7. **Months not on sale yet** (more than ~330 days out): a seasonal estimate from the cheapest trip
   of the same month a year earlier, labeled `[est]`. Never shown as a price.

With no key at all (or "Use demo data" on) everything comes from `providers/demo.ts`, labeled
`[demo]`. With some keys, a part without its key is skipped with a note; demo data is never mixed
with real data.

## Request shapes

What each provider sends and reads, so a change in an API is easy to spot. The parsers are pure
functions tested with fixtures in `src/lib/providers/providers.test.ts`.

**Aviasales** `GET /aviasales/v3/prices_for_dates` with `X-Access-Token`:
`origin`, `destination` (omitted for Anywhere, with `unique=true`), `departure_at=YYYY-MM`,
`one_way`, `direct`, `currency`, `sorting=price`, `limit=1000`. Reads `data[]`: `price` (per
person; multiplied by travellers), `airline`, `departure_at`, `return_at`, `transfers`,
`return_transfers`, `duration_to`, `duration_back`, `link` (relative to aviasales.com).

**Duffel** `POST /air/offer_requests?return_offers=true&supplier_timeout=20000` with
`Authorization: Bearer`, `Duffel-Version: v2`: `slices` (one or two), `passengers` (`type: adult`
or `age` for children), `cabin_class: economy`, `max_connections` when a stop filter is set.
Reads `data.offers[]`: `total_amount` (all passengers), `total_currency`, `owner`, `slices[]` with
`duration` (ISO 8601) and `segments[]`, `conditions.refund_before_departure`.

**LiteAPI** with `X-API-Key`: `GET /v3.0/data/hotels?latitude&longitude&radius=25000&limit=60`
(plus `starRating` for a minimum), then `POST /v3.0/hotels/rates` with `hotelIds`, `checkin`,
`checkout`, `currency`, `guestNationality`, `occupancies` (adults and child ages per room),
`maxRatesPerHotel: 1`. Reads `data[].roomTypes[]`: `offerRetailRate` (or the first rate's
`retailRate.total[0]`), `boardName`, `cancellationPolicies.refundableTag` (`RFN` = refundable).

## Browser vs APK

These APIs don't accept requests from a browser page (CORS). In the APK requests go through
Tauri's `plugin-http` (Rust), allowed only to these four hosts in
`src-tauri/capabilities/default.json`. In `npm run dev` / `preview` they go through Vite's proxy
(`/proxy/<api>/…`, `vite.config.ts`). Both are chosen in `src/lib/native.ts`.

## Discarded

| Option | Why not |
|---|---|
| Amadeus Self-Service | Shut down on 2026-07-17; keys disabled |
| Scraping Google Flights, Skyscanner or airline sites | Against their terms, breaks often, and not an official source |
| Kiwi Tequila | Closed to new accounts |
| SerpApi (Google Flights) | Paid per search; a scan of a year is hundreds of searches |
| Booking.com Demand API | Partners only |
