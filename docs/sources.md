# Sources

Where every price in Tramo comes from: the Argentine sites people already use, read straight from
them without an account or key. Since v1.0.0 there are no keyed APIs (Duffel, Aviasales and
LiteAPI were removed: the local sites already cover the routes people search, and hotels come
from Almundo).

## Argentine sites

| Site | How it's read | What it gives | File |
|---|---|---|---|
| Turismo City | WebView (Cloudflare) + its `cheapflights` GraphQL query from inside the page | Calendar: cheapest fares per day for a route and month, one way or round trip with min/max nights, from the agencies and airlines it aggregates. USD or ARS | `sites/turismocity.ts` |
| Aerolíneas Argentinas | WebView (anonymous Auth0 token) + its `/v1/flights/offers?flexDates=true` from inside the page | The airline's cheapest fare for every day of the month, per direction, final price in ARS with taxes | `sites/aerolineas.ts` |
| JetSMART | Direct HTTP (`origin.jsrtff.it.jetsm.art/availability/plain`) | Its fare cache: every flight per date with price including taxes, ARS and USD | `sites/jetsmart.ts` |
| Despegar | WebView (DataDome): its results page, reading the `flights-busquets/api/v1/web/search` response | Exact dates: what Despegar sells, final price | `sites/despegar.ts` |
| Almundo | Direct HTTP (`/flights/results/api/clusters`) | Exact dates: what Almundo sells, final price in ARS or USD | `sites/almundo.ts` |
| Almundo hotels | Direct HTTP: `/bff/home/components/autocomplete/hotels/{city}?brand=almundo` for the city id (`NEW2198`), then `/hotels/results/api/search/{id}?date=in,out&rooms=2!1-7&type=CITY&currencyCode=ARS` | Hotels for a city and dates: stars, board, free cancellation, photo, final price with fees (`rate.price.total_with_service_fee`) in ARS, and a link to Almundo's results | `sites/almundo.ts` |

Almundo hotels are always asked in ARS (USD answers 500 for Argentine cities); `search.ts`
converts them like any other price.

### Aerolíneas' rate limit

Its API lets about six quick requests through and then answers without CORS headers for a minute
or two, which the WebView reports as "Failed to fetch". `aerolineas.ts` paces requests with a
token bucket (a burst of 4, then one every 6 s), and on a throttle waits a minute and retries once;
if it's still blocked it stops asking for two minutes and the search says so in plain words. A
12-month search therefore takes a couple of minutes for that site.

Flybondi isn't included: on 2026-12-01 its whole site returned Cloudflare's "Origin DNS error"
(1016), so there was nothing to read. Turismo City lists its fares anyway.

### How the WebView works

`Scraper.kt` keeps one hidden WebView per site behind the app. `sites/scraper.ts` asks it to load a
page of the site; before the site's own code runs, `sites/hook.ts` wraps `fetch` and
`XMLHttpRequest`, hands every response whose URL matches the adapter's pattern to the app, and
keeps the authorization headers the page uses. After that, the adapter can run its own `fetch`
inside the page (same cookies, same token) for the other months.

If a site shows a challenge ("Just a moment", a captcha) the search says so and Results shows
**Verify**; Settings → Sites → **Open** does the same at any time. The site's page comes to the front
with a **Done** bar: solve it (or sign in) once and the cookies stay on the phone, like the browser
profile in Job-autoapply.

Outside the APK (`npm run dev`) the WebView doesn't exist: only JetSMART and Almundo (direct HTTP
through Vite's proxy) work there.

### Maintaining an adapter

Sites change. To see what a site calls now:

```powershell
chrome --headless=new --remote-debugging-port=9222 --user-agent="<a normal Chrome UA>" about:blank
node scripts/sniff.mjs "<results page url>" 30            # every JSON request the page made
node scripts/site.mjs "<url>" "<pattern>" "<js>" 20       # the same HOOK as the APK, plus a run()
```

`SITE_OUT=file.json` saves the captures; trimmed copies live in `src/lib/sites/fixtures/` and
`sites.test.ts` tests each parser against them.

## Currency

Prices are converted to the Settings currency with official rates: the European Central Bank's
(Frankfurter) and, for the peso, the BCRA's official dollar
(`api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD`). The original amount stays in
`original` and shows in the detail. The sites' final prices already include their taxes, but not
the RG5617 perception charged on dollar fares paid in pesos.

## How a search uses them

`src/lib/search.ts`:

1. **Range or next N months** → every calendar source (Turismo City, Aerolíneas, JetSMART)
   for every month on sale, sources in parallel, months three at a time (WebView sites one at a
   time). Without any calendar source: six sample dates with the exact-date sources.
2. **Exact dates** → every exact-date source (Aerolíneas, Despegar, Almundo) plus the
   calendars filtered to that day.
3. Duplicates (same route, times and airline) keep the cheapest. Each result says its site.
4. **Check live price** in a trip asks the exact-date sources for those dates and lists what each
   sells, with a link to buy it there.
5. **Months not on sale yet** (more than ~330 days out): a seasonal estimate, labeled "Estimado".
6. **Stays**: Almundo hotels for the 16 cheapest flights with distinct dates; more on demand by
   tapping a day in the calendar. With Almundo off there are no stays.
7. **Watched searches** run the same search again (every 12 h, every 3 h with a price alert) and
   notify when the cheapest drops below the alert (`watch.svelte.ts`).

With "Use demo data" on, or every source off, everything comes from `providers/demo.ts`, labeled
"Ejemplo"; demo data is never mixed with real data.

## Discarded

| Option | Why not |
|---|---|
| Amadeus Self-Service | Shut down on 2026-07-17 |
| Calling Turismo City, Aerolíneas or Despegar directly over HTTP | Cloudflare, a token minted by the page, and DataDome: answers 403 or 401 without a real browser |
| A captcha-solving service | Paid, and the one-time manual solve in the WebView is enough |
| Google Flights scraping | Not an Argentine site, already one tap away from every result |
| Keyed international APIs (Duffel, Aviasales, LiteAPI) | Removed in v1.0.0: a key per person to get and paste, and the Argentine sites already cover the searches; "Anywhere" left with Aviasales |
