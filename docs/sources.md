# Sources

Where every price in Tramo comes from. The main sources are the Argentine sites people already
use, read straight from them without an account. The international APIs are optional, with the
person's own key.

## Argentine sites (no key)

| Site | How it's read | What it gives | File |
|---|---|---|---|
| Turismo City | WebView (Cloudflare) + its `cheapflights` GraphQL query from inside the page | Calendar: cheapest fares per day for a route and month, one way or round trip with min/max nights, from the agencies and airlines it aggregates. USD or ARS | `sites/turismocity.ts` |
| Aerolíneas Argentinas | WebView (anonymous Auth0 token) + its `/v1/flights/offers?flexDates=true` from inside the page | The airline's cheapest fare for every day of the month, per direction, final price in ARS with taxes | `sites/aerolineas.ts` |
| JetSMART | Direct HTTP (`origin.jsrtff.it.jetsm.art/availability/plain`) | Its fare cache: every flight per date with price including taxes, ARS and USD | `sites/jetsmart.ts` |
| Despegar | WebView (DataDome): its results page, reading the `flights-busquets/api/v1/web/search` response | Exact dates: what Despegar sells, final price | `sites/despegar.ts` |
| Almundo | Direct HTTP (`/flights/results/api/clusters`) | Exact dates: what Almundo sells, final price in ARS or USD | `sites/almundo.ts` |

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

## Optional APIs (your own key, Settings → APIs)

| Part | Source | What it adds | Cost |
|---|---|---|---|
| Calendar and Anywhere | [Aviasales Data API](https://support.travelpayouts.com/hc/en-us/articles/203956163) | International routes and the only source for "Anywhere" | Free |
| Exact dates | [Duffel](https://duffel.com/docs/api/v2/offer-requests) | Live offers from airlines worldwide (NDC and GDS) | Free search up to a 1500:1 search-to-booking ratio, about USD 0.005 per search beyond it; Tramo never books |
| Stays | [LiteAPI](https://docs.liteapi.travel/reference) | Hotel rates for Flight + stay and Stay | Free account |

## Currency

Prices are converted to the Settings currency with official rates: the European Central Bank's
(Frankfurter) and, for the peso, the BCRA's official dollar
(`api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones/USD`). The original amount stays in
`original` and shows in the detail. Argentine sites' final prices already include their taxes;
foreign sources don't include the RG5617 perception charged when paying in pesos.

## How a search uses them

`src/lib/search.ts`:

1. **Range or next N months** → every calendar source (Turismo City, Aerolíneas, JetSMART, Aviasales)
   for every month on sale, sources in parallel, months three at a time (WebView sites one at a
   time). Without any calendar source: six sample dates with the exact-date sources.
2. **Exact dates** → every exact-date source (Aerolíneas, Despegar, Almundo, Duffel) plus the
   calendars filtered to that day.
3. Duplicates (same route, times and airline) keep the cheapest. Each result says its site.
4. **Check live price** in a trip asks the exact-date sources for those dates and lists what each
   sells, with a link to buy it there.
5. **Months not on sale yet** (more than ~330 days out): a seasonal estimate, labeled `[est]`.
6. **Stays**: LiteAPI (key) for the 16 cheapest flights; more on demand from the calendar.

With "Use demo data" on, or every source off, everything comes from `providers/demo.ts`, labeled
`[demo]`; demo data is never mixed with real data.

## Discarded

| Option | Why not |
|---|---|
| Amadeus Self-Service | Shut down on 2026-07-17 |
| Calling Turismo City, Aerolíneas or Despegar directly over HTTP | Cloudflare, a token minted by the page, and DataDome: answers 403 or 401 without a real browser |
| A captcha-solving service | Paid, and the one-time manual solve in the WebView is enough |
| Google Flights scraping | Not an Argentine site, already one tap away from every result |
