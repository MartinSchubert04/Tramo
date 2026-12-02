# Plan

Tramo's build plan. Each stage has what it delivers, how it's verified and what state it's in.

## Goal

Find the cheapest way to make a trip from the phone: just the flight, flight + stay, or just the
stay. The person gives an origin and a destination, exact dates, a range or "the next N months" up
to two years, and filters however they want; prices come from the Argentine travel sites, read
without an account, and each result links to the site or the airline to book.

**Done means:** `npm run check` with no errors or warnings, `npm test` and `npm run build` pass,
the Android workflow builds the APK, and a search of each kind works with demo data in headless
Chrome at phone size.

## Stages

| # | Stage | Delivers | Verification | Status |
|---|---|---|---|---|
| 1 | Core | Data model, dates in UTC with the sale limit, airports (OurAirports, 3,200+ with city codes) and Telescope-style search, ECB currency | vitest | Done |
| 2 | Sources | Aviasales month calendar, Duffel live offers, LiteAPI hotels (all removed in v1.0.0), demo data; pure parsers with documented-response fixtures | vitest | Done |
| 3 | Search | Orchestrator: source per part, month scan three at a time, stays for the 16 best flights, seasonal estimates for months not on sale, filters without refetch, watched searches | vitest | Done |
| 4 | Interface | Neovim look (winbar, statusline tabs, buffers, command line, floating windows, Telescope picker; replaced by cards in v1.0.0), Search, Results (list + price calendar), trip detail with official links and Check live price, Watch, Settings | Headless Chrome at 412×915 with demo data | Done |
| 5 | Android APK | Tauri 2 with plugin-http (no CORS) and plugin-opener, dark window, edge to edge, updater from GitHub Releases (Haze/GymTrack), CI with debug APK per push and signed APK + `latest-android.json` per tag | CI run | Done (v0.1.2) |
| 6 | Argentine sites (v0.2.0) | Turismo City, Aerolíneas, Despegar through a hidden WebView with an injected hook (Scraper.kt); JetSMART and Almundo over HTTP; providers in parallel; one-way legs paired into round trips; BCRA dollar for ARS; Settings → Sites with Open to sign in or pass a captcha; Verify in Results | Parsers against real trimmed responses; JetSMART and Almundo live in the browser; the WebView sites on the emulator | Done |
| 7 | Spanish and countries (v0.3.0) | Every text in Spanish, search by country, a plain travel-app Search screen | Headless Chrome | Done |
| 8 | Friendly app, alerts, local hotels (v1.0.0) | Every screen as cards (Results, trip detail, Vigiladas, Ajustes) with an icon tab bar; price alerts per watched search with Android notifications; Almundo hotels for stays; Aerolíneas pacing; keyed APIs and "Anywhere" removed, with a migration of stored data | vitest; headless Chrome at 412×740–820; CI | Done |

## Decisions

| Decision | Chosen | Discarded and why |
|---|---|---|
| Stack | Svelte 5 + Vite + Tauri 2 Android, like GymTrack (logic in TS, tested with vitest) | Rust core like Haze: the logic is HTTP and data shaping, TS keeps it testable without a device |
| Calendar source | The sites' own month calendars (Turismo City, Aerolíneas, JetSMART) | Aviasales Data API (v0.1–v0.3, needed a key); Duffel per day: 365 live searches for a year |
| Live fares | The exact-date sites (Aerolíneas, Despegar, Almundo) | Duffel (v0.1–v0.3, needed a key); Amadeus Self-Service: shut down July 2026 |
| Hotels | Almundo's hotel search (plain HTTP, no key) | LiteAPI (v0.1–v0.3, needed a key); Booking Demand API: partners only |
| Booking | Links to the airline's site and Google Flights/Hotels | Booking inside the app: payments, PCI, support; not the goal |
| Beyond ~11 months | Seasonal estimate from the same month a year earlier, labeled | Showing nothing: the person asked for up to two years ahead; inventing prices: misleading |
| Flight + stay | Price stays for the 16 cheapest distinct flights, more on demand from the calendar | Every flight: hundreds of hotel requests per search |
| Keys | None since v1.0.0 | The person's own keys in Settings (v0.1–v0.3): a hassle for what the local sites already give |
| Price alerts | Checked by the app itself: on open, on coming back, every 30 min while alive; a local notification (plugin-notification) | A server that checks and pushes: a backend to run and the person's searches leaving the phone |
| Argentine sites | Read from their own pages in a hidden WebView (or plain HTTP when they allow it) | Direct HTTP for all: Cloudflare, DataDome and a page-minted token answer 403/401; a remote headless browser: a server to run |
| Aerolíneas round trips | One-way calendars per direction, paired in the app | Its round-trip calendar: only prices returns after the chosen outbound |

## Pending

Ordered by how much they contribute versus how much they cost.

| What | Notes |
|---|---|
| Alerts with the app closed | Today alerts are checked while the app is open or in the background, and on the next open if Android killed it. A WorkManager job in `gen/android` could run the check with the app closed, but the WebView sites need the app's page |
| Multi-city and open-jaw | The sites' calendars are one route at a time; Despegar and Almundo sell multi-city on exact dates |
| Nearby airports | Search EZE + AEP + MVD at once ("within 300 km"), using `distanceKm` |
| Cabin class | Almundo and Despegar take a cabin; the calendars are economy only |
| Bags | Almundo and Despegar return baggage per offer; show it and filter "with checked bag" |
| More hotel sources | Despegar hotels through the same WebView approach |
| Flybondi | Its site was down (Cloudflare 1016) on 2026-12-01; add an adapter when it's back |
