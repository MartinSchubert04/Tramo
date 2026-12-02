# DESIGN.md

Tramo's design system. Format: [awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
(nine sections). It takes Ethereon's Neovim theme (colors, palettes, JetBrains Mono) and uses it
for a regular, friendly travel app. Read before touching the interface.

**History.** v0.1–v0.2 dressed every screen as Neovim (winbar path, statusline tabs, numbered
lines, `[source]` tags). Martin found it "muy de programador": v0.3.0 made Search a plain travel
form, and **v1.0.0 did the same to every screen** (Results, trip detail, Vigiladas, Ajustes, the
tab bar). What's left of Neovim is the palette, the monospace font and the Telescope-like picker.

## 1. Visual theme and atmosphere

Near-black, grays, one bright color for what matters, everything in monospace. Screens are built
from rounded cards on the page background:

- **Top bar** on every tab but Search: a big title and one line under it (the route, a hint),
  icon buttons on the right (watch, filters, refresh).
- **Search** has no bar: the brand, "¿A dónde querés ir?" and the form, sized to fit a phone
  screen without scrolling.
- **Cards** hold everything: a trip, a watched search, a group of settings rows, a key/value block.
- **Tab bar** at the bottom: an icon and a short label per tab, the active one in a pill; counts
  as a small badge on the icon (capped at `999+`, so it never pushes the label out).
- **Sheets** rise from the bottom with a title and a close button.
- **Empty states**: a round icon, a title, one sentence and a button to what to do next.

- **Density:** medium. Rows 46–56 px, 12–16 px padding.
- **Voice:** literal, in Spanish with "vos". "Buscar vuelos", "Filtros", "Ver precio de hoy",
  "Comprar en Iberia", "Avisame si baja de". No jargon a person has to decode.

## 2. Colors and roles

All colors are variables in `src/styles/themes.css`; components have none of their own.

| Variable | Role |
|---|---|
| `--bg`, `--panel`, `--panel-2` | Page, cards and sheets, raised controls |
| `--line`, `--line-strong` | Hairlines inside cards, control borders |
| `--text`, `--text-2`, `--text-3` | Primary, secondary, hints |
| `--accent`, `--accent-ink` | Primary button, active tab and segment, icons in rows, the trend line |
| `--syn-num` | Hotel stars |
| `--syn-key`, `--syn-kw`, `--syn-op`, `--syn-str` | Small details (calendar month titles, toast icons) |
| `--cheap`, `--mid`, `--pricey` | Calendar thirds, the cheapest total, a watch under its alert |
| `--ok`, `--warn`, `--danger` | Live fares and price drops; estimates and demo; errors and rises |

| Theme | Background | Accent | From |
|---|---|---|---|
| Neovim (default) | `#0c0c0c` | `#d0d0d0` | Ethereon's Neovim theme |
| Nightshade | `#0f0b16` | `#b794f6` | Ethereon palette |
| Oxblood | `#1c0c10` | `#d4646e` | Ethereon palette |
| Paper | `#f3f1ec` | `#3f3a35` | Ethereon palette, the light one |

## 3. Typography

JetBrains Mono for everything (bundled, 400 and 700). 14 px base; 12–13 px for secondary lines;
21–22 px bold for screen titles; 20–26 px bold for a watched price and a trip's total. Prices use
`tabular-nums` (`.num`).

## 4. Components

| Component | Where | Notes |
|---|---|---|
| Top bar | `.topbar` in `base.css` | `.heading` with `h1` and `.sub`; icon buttons after it |
| Tab bar | `TabBar.svelte` | Four tabs with lucide icons; `badge()` in `format.ts` caps counts at `999+` |
| Card | `.card` | Rounded panel; `.item` rows (`.txt` with `.name`/`.desc`, control on the right), `.kv` key/value rows |
| Segmented | `.seg` | Kind of trip, round trip or one way, list or calendar |
| Switch | `.switch` | A checkbox styled as a toggle (sites, demo data) |
| Pills | `.pill` (`ok`, `warn`, `bad`, `best`) | Where a price comes from, "El más barato", price change in Vigiladas |
| Chips | `.chip` | Toggles and quick choices (themes, −10 %) |
| Sheet | `Sheet.svelte` | Bottom sheet; `full` for the picker; Back closes it; `footer` snippet for actions |
| Picker | `Picker.svelte` | Search field, country header, recent places |
| Calendar | `Calendar.svelte` | Month grids, Monday first, cells colored by thirds, ★ cheapest |
| TripLine | `TripLine.svelte` | A result card: route, dates and nights, airline/stops/time, hotel, total and split, source pill |
| TripSheet | `TripSheet.svelte` | Total, flight and stay as `.kv` cards, buy/compare buttons, today's fares, other hotels |
| AlertSheet | `AlertSheet.svelte` | A watch's price alert: numeric field, −5/−10/−20 % chips, save or remove |
| Progress | `.progress` | The search's bar, with what is being asked |

## 5. Layout

One column, max 720 px. The top bar scrolls with the page; the tab bar is fixed at the bottom
(hidden while the keyboard is open); content padded for both safe areas. Search must fit a
412×740 screen without scrolling up to the Search button.

## 6. Depth

Flat. Only sheets and toasts have a shadow (`--pop-shadow`); the backdrop dims the page.

## 7. Motion

Sheets rise (280 ms), toasts slide in, spinners turn, the progress bar grows. All of it goes to
zero with "reduce motion".

## 8. Touch

Targets ≥ 36 px (rows 46–56 px, buttons 40 px, the main Search 52 px). Steppers instead of number
keyboards for counts; `inputmode="numeric"` where a number is typed (max price, price alert).
Toasts dismiss with a swipe.

## 9. Do and don't

- Do label every price with its source (a pill: the site, "Estimado", "Ejemplo"). Don't show an
  estimate as a price.
- Do say things in words ("1 escala", "hace 2 h", "Te avisamos si baja de USD 1.650"). Don't bring
  back line numbers, `[tags]`, paths or `:commands`.
- Do keep one bright color for what matters (the cheapest, the primary action). Don't add colors
  outside `themes.css`.
