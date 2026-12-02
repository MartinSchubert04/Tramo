# CLAUDE.md

Tramo: a phone app to find the cheapest way to travel, as a flight, a stay, or both. Give it an
origin and a destination, exact dates, a date range or "the next N months" (up to two years),
filter however you like, and it ranks the options. Prices come from the Argentine sites people use
(Turismo City, Aerolíneas Argentinas, JetSMART, Despegar, Almundo, and Almundo's hotels), read
straight from them without an account or key. Watched searches can have a price alert that sends
an Android notification. Svelte 5 + Vite with Ethereon's Neovim palette in a friendly card layout,
shipped as an Android APK built with Tauri 2, with Haze's in-app updates from GitHub Releases.

## Where each decision lives

| Question | File |
|---|---|
| What the app does and how to run it | `README.md` |
| Stages, what's missing, discarded alternatives | `docs/PLAN.md` |
| Which site gives what, how each is read, how to fix one that changed | `docs/sources.md` |
| How the interface should look | `DESIGN.md` |
| The APK: plugins, build, CI, signing, updates | `docs/android.md` |
| What each module does | header comment of each file in `src/lib/`, `src/components/`, `src/views/` |

## Commands

```powershell
npm run dev      # the app with live reload (APIs through Vite's proxy), also reachable from the LAN
npm run check    # svelte-check
npm test         # vitest (src/lib/**/*.test.ts), no network
npm run coverage # vitest with coverage of src/lib (what the README badge shows)
npm run build    # production build in dist/
npm run places   # regenerate src/lib/places.data.json from OurAirports
node scripts/sniff.mjs <url>             # what JSON a site's page requests (headless Chrome on :9222)
node scripts/site.mjs <url> <pattern>    # the APK's HOOK in Chrome: captures, plus a run() of your JS
npm run android:apk   # debug APK for arm64 (needs ANDROID_HOME and NDK_HOME, see docs/android.md)
```

Before calling a change done: `npm run check` with no errors or warnings, `npm test` and
`npm run build` pass. If the change touches `src-tauri/` or `gen/android`, the Android workflow
must pass too (it builds the APK on every push).

## Checking it visually

The emulator is slow (time and tokens): don't use it by default.

- **Confident it's right** (a text, a value, logic covered by tests): don't look at it.
- **Needs a look** (layout, a new screen): headless Chrome at phone size against `npm run dev`
  with demo data (Ajustes → Datos de ejemplo), driven with `scripts/cdp.mjs`:
  `chrome --headless=new --remote-debugging-port=9222 --window-size=412,915 --force-device-scale-factor=2 http://localhost:5173`
  then `node scripts/cdp.mjs eval "<js>"` and `node scripts/cdp.mjs shot shot.png`.
- **Only on the emulator or a phone**: things that depend on the APK (the WebView sites, plugin-http,
  opening links, the updater, the Back button), or when the person asks. The WebView sites can be
  tried in desktop Chrome with `scripts/site.mjs` first.
- **Don't run the emulator or local APK builds on Martin's PC by default.** In December 2026 the
  emulator plus a local `tauri android build` (cargo, Gradle and Kotlin daemons) plus headless
  Chrome used up all virtual memory and froze it. The APK is built by `android.yml` on every push;
  read that run instead. If a device test is truly needed, ask first, run one heavy thing at a
  time, and afterwards stop the Gradle daemons and `cargo clean`.

## Versions: commit, tag and push

Every finished fix or feature (check, tests and build green) gets published without waiting to be
asked: bump the version, commit, tag, and push `main` and the tag.

- **Which number goes up** (semver, `MAJOR.MINOR.PATCH`, on top of `git tag --sort=-v:refname`):
  - `x.y.Z` (patch): fixes and small tweaks to something that already existed (a text, a width,
    a bug).
  - `x.Y.0` (minor): something new that can be used (a filter, a source, a screen), without
    breaking anything.
  - `X.0.0` (major): breaks something that already exists (the stored data format without a
    migration in `store.svelte.ts` `normalize`, removing a feature). Ask before bumping it.
- **Where the version lives** (all the same): `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, and the `tramo` entries in `package-lock.json` and
  `src-tauri/Cargo.lock` (careful with blind replacing: dependencies may have the same number).
  The CI builds the APK with the version from the tag.
- **Commit**: `vX.Y.Z: <summary>`, a blank line, and in the body one line per change, in
  Spanish, ending with the version (see `git log`). Tag `vX.Y.Z` on that commit: the tag makes
  `android.yml` publish the signed APK and `latest-android.json` in the GitHub Release, which is
  what installed apps check to update themselves.
- Changes that are neither a fix nor a feature (docs, this file, CI) are committed and pushed
  without a tag.
- No `Co-Authored-By` trailer.

## Structure

```
src/lib/                  logic without UI (tested with vitest)
  types.ts                data model: Query, Flight, Stay, Trip, SearchResult, Settings, Watch
  search.ts               the orchestrator: which source for what, month scan, stays for the best
                          flights, currency, seasonal estimates; combine() builds trips per filters
  sites/                  Argentine sites: turismocity.ts, aerolineas.ts (paced: its API throttles),
                          despegar.ts (WebView), jetsmart.ts, almundo.ts (flights and hotels, direct
                          HTTP); scraper.ts (bridge to Scraper.kt), hook.ts (script injected in their
                          pages), legs.ts (pairing one-way legs into round trips), fixtures/ (real
                          trimmed responses)
  providers/              demo.ts (made-up data, labeled "Ejemplo")
  filters.ts              filters and sorting, applied after searching (no refetch)
  dates.ts                YYYY-MM-DD in UTC, months to scan, the ~330-day sale limit
  query.ts                defaults, validation, the summary in words ("Vuelo · ida y vuelta · 2 adultos"), normalize()
  places.ts               airports and city codes (places.data.json); search by city, airport, code or
                          country (Spanish or English, aliases like "inglaterra", "eeuu")
  fx.ts                   ECB rates (Frankfurter) and the BCRA's official dollar for ARS, cached 12 h
  links.ts                official airline sites, Google Flights and Google Hotels links
  native.ts               browser vs APK: HTTP (Vite proxy or plugin-http), opening links, notifications
  store.svelte.ts         settings, draft, recent, watches in localStorage; normalize() for old data
  watch.svelte.ts         watched searches, price history, price alerts and their notification,
                          refresh on open / on return / every 30 min
  run.svelte.ts           running a search from the UI, progress
  nav.svelte.ts           tabs, sheets and the phone's Back button (from GymTrack)
  ui.svelte.ts            toasts, confirm, themes, motion (from GymTrack)
  updater.svelte.ts       in-app updates (from GymTrack/Haze)
src/components/           reusable pieces: Sheet (bottom sheet), Picker (Telescope), Calendar,
                          TripLine, TripSheet, FilterSheet, WhenSheet, TravellersSheet, AlertSheet,
                          TabBar
src/views/                one per tab: Search, Results, Watch, Settings
src/styles/               themes.css (Ethereon's Neovim theme and palettes), base.css (shared pieces:
                          top bar, tab bar, cards, rows, pills, switches)
scripts/places.mjs        builds the airport list; cdp.mjs drives headless Chrome; sniff.mjs and
                          site.mjs inspect a site's requests and test an adapter
src-tauri/                the Android app (Tauri 2): plugins, and gen/android committed with Updater.kt
                          and Scraper.kt (the WebView sites) (docs/android.md)
.github/workflows/        ci.yml (check + tests + build, coverage badge), android.yml (APK, Release on tags)
```

## Project rules

- **One adapter per site.** What Tramo knows about a site (URLs, patterns, fields) lives only in its
  file in `sites/`, with a pure parser tested against a trimmed real response in `fixtures/`. A new source = that file plus one line in `sourcesFor` (and `SITES`).
- **Read like a person would.** One page load per site to get its session, then its own API from
  inside that page; one site's requests one at a time (`serial`). No captcha solvers: a challenge
  is solved once by the person (Settings → Sites → Open, or Verify in Results).
- **Say where each price comes from.** Live airline fares, recent cached fares, estimates and demo
  data are labeled as such in the UI; an estimate is never shown as a price.
- **Sessions stay on the phone.** Site cookies live in the WebView's CookieManager; searches,
  watches and alerts in localStorage. No backend, no keys (removed in v1.0.0); never add a
  secret to the repo or a log.
- **Filters don't refetch.** Anything that can be decided after searching goes in `filters.ts` or
  `combine()`; only what the sites need (direct only, minimum stars) goes into requests.
- **Old data must keep loading.** A new field gets a default in `normalize()` (`store.svelte.ts`,
  `query.ts`); a breaking change is a major version with a migration.
- **Themes only through variables.** Colors live in `src/styles/themes.css`; components have no
  hardcoded colors. A new theme = one block there + one line in `THEMES` in `src/lib/ui.svelte.ts`.
- **Clean components.** Logic goes in `src/lib/` (testable, no DOM); components render and call it.
  No dead code, no commented-out code, no unused props or imports.
- **Every file starts with a comment** saying what it does and why, in Spanish.
- **Phone first.** Touch targets of at least 36 px, numeric keyboards on number fields, every
  sheet closes with the phone's Back button (`nav.layer`).
- Docs in English; code comments and commit bodies in Spanish; **interface text in Spanish**
  (rioplatense, "vos": "Elegí", "Tocá"), literal (see `DESIGN.md`). Martin asked for it in
  v0.3.0; this overrides the "English UI" rule of his other repos.
- **Rust disk space.** `src-tauri/target/` grows fast. `--release` only to publish or test the
  installer; after testing a build, `cargo clean` in `src-tauri/` (as in Ethereon and Haze).
