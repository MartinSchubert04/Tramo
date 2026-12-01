# Plan

Tramo's build plan. Each stage has what it delivers, how it's verified and what state it's in.

## Goal

Find the cheapest way to make a trip from the phone: just the flight, flight + stay, or just the
stay. The person gives an origin and a destination (or "anywhere"), exact dates, a range or "the
next N months" up to two years, and filters however they want; prices come from official APIs and
each result links to the airline's own site to book.

**Done means:** `npm run check` with no errors or warnings, `npm test` and `npm run build` pass,
the Android workflow builds the APK, and a search of each kind works with demo data in headless
Chrome at phone size.

## Stages

| # | Stage | Delivers | Verification | Status |
|---|---|---|---|---|
| 1 | Core | Data model, dates in UTC with the sale limit, airports (OurAirports, 3,200+ with city codes) and Telescope-style search, ECB currency | vitest | Done |
| 2 | Sources | Aviasales month calendar, Duffel live offers, LiteAPI hotels, demo data; pure parsers with documented-response fixtures | vitest | Done |
| 3 | Search | Orchestrator: source per part, month scan three at a time, stays for the 16 best flights, seasonal estimates for months not on sale, filters without refetch, watched searches | vitest | Done |
| 4 | Interface | Neovim look (winbar, statusline tabs, buffers, command line, floating windows, Telescope picker), Search, Results (list + price calendar), trip detail with official links and Check live price, Watch, Settings with keys | Headless Chrome at 412×915 with demo data | Done |
| 5 | Android APK | Tauri 2 with plugin-http (no CORS) and plugin-opener, dark window, edge to edge, updater from GitHub Releases (Haze/GymTrack), CI with debug APK per push and signed APK + `latest-android.json` per tag | CI run | Done (v0.1.2) |
| 6 | Argentine sites (v0.2.0) | Turismo City, Aerolíneas, Despegar through a hidden WebView with an injected hook (Scraper.kt); JetSMART and Almundo over HTTP; providers in parallel; one-way legs paired into round trips; BCRA dollar for ARS; Settings → Sites with Open to sign in or pass a captcha; Verify in Results | Parsers against real trimmed responses; JetSMART and Almundo live in the browser; the WebView sites on the emulator | Done |

## Decisions

| Decision | Chosen | Discarded and why |
|---|---|---|
| Stack | Svelte 5 + Vite + Tauri 2 Android, like GymTrack (logic in TS, tested with vitest) | Rust core like Haze: the logic is HTTP and data shaping, TS keeps it testable without a device |
| Calendar source | Aviasales Data API: one request per month gives every day | Duffel per day: 365 live searches for a year; SerpApi: paid per search |
| Live fares | Duffel (airline NDC/GDS content) | Amadeus Self-Service: shut down July 2026 |
| Hotels | LiteAPI | Booking Demand API: partners only; Duffel Stays: needs approval |
| Booking | Links to the airline's site and Google Flights/Hotels | Booking inside the app: payments, PCI, support; not the goal |
| Beyond ~11 months | Seasonal estimate from the same month a year earlier, labeled | Showing nothing: the person asked for up to two years ahead; inventing prices: misleading |
| Flight + stay | Price stays for the 16 cheapest distinct flights, more on demand from the calendar | Every flight: hundreds of hotel requests per search |
| Keys | The person's own, in Settings | A shared backend with Tramo's keys: a server to run, keys to protect, quotas shared |
| Argentine sites | Read from their own pages in a hidden WebView (or plain HTTP when they allow it) | Direct HTTP for all: Cloudflare, DataDome and a page-minted token answer 403/401; a remote headless browser: a server to run |
| Aerolíneas round trips | One-way calendars per direction, paired in the app | Its round-trip calendar: only prices returns after the chosen outbound |

## Pending

Ordered by how much they contribute versus how much they cost.

| What | Notes |
|---|---|
| Notify a price drop | Today watched searches refresh when the app opens. A background check (WorkManager in `gen/android`) with a notification when the cheapest drops |
| Multi-city and open-jaw | Duffel supports several slices; the calendar source doesn't |
| Nearby airports | Search EZE + AEP + MVD at once ("within 300 km"), using `distanceKm` |
| Cabin class | Duffel takes `cabin_class`; Aviasales has `trip_class` |
| Bags | Duffel returns baggage per offer; show it and filter "with checked bag" |
| More hotel sources | Despegar and Almundo hotels through the same WebView approach; Duffel Stays once approved |
| Flybondi | Its site was down (Cloudflare 1016) on 2026-12-01; add an adapter when it's back |
