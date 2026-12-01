<p align="center"><img src="public/icon.svg" alt="Tramo" width="96" /></p>

[![CI](https://github.com/MartinSchubert04/Tramo/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MartinSchubert04/Tramo/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/MartinSchubert04/Tramo/badges/coverage.json)](https://github.com/MartinSchubert04/Tramo/actions/workflows/ci.yml)
[![Android](https://github.com/MartinSchubert04/Tramo/actions/workflows/android.yml/badge.svg)](https://github.com/MartinSchubert04/Tramo/actions/workflows/android.yml)
[![Release](https://img.shields.io/github/v/release/MartinSchubert04/Tramo)](https://github.com/MartinSchubert04/Tramo/releases/latest)
![Android](https://img.shields.io/badge/Android-APK-3DDC84?logo=android)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri)
![Svelte 5](https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte)

# Tramo

Find the cheapest way to make a trip, from the phone. Just the flight, flight + stay, or just the
stay; to a city or to anywhere; on exact dates, inside a range, or any time in the next 1 to 24
months. Filter however you want and book on the airline's own site.

It looks like Neovim (Ethereon's theme): a winbar with the screen's path, the statusline as the
tab bar, results as a buffer with line numbers, the search summarised as a command:

```
:trip BUE MAD --rt --next 12m --nights 5-15 --adults 2
```

## What it does

- **Three kinds of trip**: Flight, Flight + stay (total of both), Stay.
- **Any way of saying when**: exact dates; a range (leave after X, back by Y); or flexible, the
  next 1, 3, 6, 12, 18 or 24 months, with minimum and maximum nights. Airlines sell about 11 months
  ahead: later months show a seasonal estimate (`[est]`) until they go on sale.
- **Anywhere**: leave the destination empty and it lists the cheapest places you can fly to.
- **Price calendar**: every departure day colored by price (cheap, mid, pricey), ★ on the cheapest.
- **Filters** (applied instantly, no new search): max total, stops, max flight time, departure time
  of day, weekday, airlines to hide, hotel stars, guest rating, free cancellation; sort by price,
  duration or date.
- **Official sources** with your own free keys: live airline fares (Duffel), the cheapest recent
  fares per day for the calendar (Aviasales data), hotel rates (LiteAPI), ECB exchange rates. Each
  price says where it comes from (`[live]`, `[recent]`, `[est]`, `[demo]`). See
  [docs/sources.md](docs/sources.md).
- **Book where it's official**: "Book on <airline>" opens the airline's site; Google Flights and
  Google Hotels open with the route and dates filled in. "Check live price" confirms a calendar
  fare with the airline.
- **Watch** a search: it re-checks when you open the app (twice a day at most) and shows the
  price history and how much it moved.
- **Works without keys** in demo mode (made-up prices, clearly labeled), to try it.
- Four themes (Neovim, Nightshade, Oxblood, Paper), any of 29 currencies, updates itself from
  GitHub Releases.

## Install

Download `Tramo-X.Y.Z-android.apk` from the [latest Release](https://github.com/MartinSchubert04/Tramo/releases/latest)
on the phone and open it. After that it updates itself.

Then in **Settings → Sources** paste the keys you have (all free to get; links in the app):

| Key | Unlocks |
|---|---|
| Aviasales Data API (Travelpayouts) | The calendar: ranges, flexible dates, Anywhere |
| Duffel | Live airline fares for exact dates and "Check live price" |
| LiteAPI | Hotels for Flight + stay and Stay |

## Development

```powershell
npm install
npm run dev        # http://localhost:5173, APIs through Vite's proxy
npm test           # logic tests, no network
npm run check      # svelte-check
npm run build
npm run android:apk   # see docs/android.md
```

| Doc | What's in it |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Commands, structure, rules, how versions are published |
| [DESIGN.md](DESIGN.md) | The Neovim look and its components |
| [docs/sources.md](docs/sources.md) | Which API gives what, request shapes, discarded options |
| [docs/PLAN.md](docs/PLAN.md) | Stages, decisions, pending |
| [docs/android.md](docs/android.md) | The APK, CI, signing, updates |
