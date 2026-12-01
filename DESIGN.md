# DESIGN.md

Tramo's design system. Format: [awesome-design-md](https://github.com/VoltAgent/awesome-design-md)
(nine sections). It takes Ethereon's Neovim theme (colors, palettes, JetBrains Mono) and turns
Neovim's pieces into a phone interface. Read before touching the interface.

**Since v0.3.0** the Search screen and the place picker look like a regular travel app (rounded
cards, icons, plain labels, a big Search button) and every text is in Spanish: Martin found the
command line and numbered lines on Search "muy de programador". The Neovim furniture stays where
it reads as data (Results list, trip detail, statusline).

## 1. Visual theme and atmosphere

A travel search that feels like an editor: near-black, grays, one bright color for what matters,
everything in monospace. Neovim's furniture carries the identity, not decoration:

- **Winbar** at the top: the screen as a path (`tramo://results/BUE→MAD`).
- **Statusline** at the bottom, which is also the tab bar: the active tab is the mode block,
  inverted and in capitals (`RESULTS 42`), the others are lowercase buffer names.
- **Buffers**: lists are lines with a line number in the gutter, hairline separators.
- **Floating windows**: sheets with the title on the border (`─ Filters`).
- **Picker**: a search field with a magnifier; typing a country shows "Reino Unido · 41
  aeropuertos" and lists them.
- **Empty buffers** show `~` lines.

- **Density:** medium-high. 46 px lines, 12–14 px padding.
- **Voice:** literal, in Spanish with "vos". "Buscar vuelos", "Filtros", "Ver precio de hoy",
  "Comprar en Iberia". The vim flavor is in the furniture, never in labels a person has to decode.

## 2. Colors and roles

All colors are variables in `src/styles/themes.css`; components have none of their own.

| Variable | Role |
|---|---|
| `--bg`, `--panel`, `--panel-2` | Page, buffers and sheets, raised controls |
| `--line`, `--line-strong` | Hairlines, control borders |
| `--text`, `--text-2`, `--text-3` | Primary, secondary, gutter and hints |
| `--accent`, `--accent-ink` | Mode block, primary button, selection |
| `--syn-key` | Keys in key/value lines (`from`, `when`), links |
| `--syn-num` | Airport codes, numbers, stars |
| `--syn-str` | Hotel names, "ok" values |
| `--syn-kw` | The command line, month titles, prompts |
| `--syn-op` | Arrows and operators (`→`) |
| `--cheap`, `--mid`, `--pricey` | Calendar thirds, the cheapest total |
| `--ok`, `--warn`, `--danger` | Live fares and price drops; estimates and demo; errors and rises |

| Theme | Background | Accent | From |
|---|---|---|---|
| Neovim (default) | `#0c0c0c` | `#d0d0d0` | Ethereon's Neovim theme |
| Nightshade | `#0f0b16` | `#b794f6` | Ethereon palette |
| Oxblood | `#1c0c10` | `#d4646e` | Ethereon palette |
| Paper | `#f3f1ec` | `#3f3a35` | Ethereon palette, the light one |

## 3. Typography

JetBrains Mono for everything (bundled, 400 and 700). 14 px base; 12–12.5 px for secondary lines;
26 px bold for the total in a trip's detail. Columns of prices use `tabular-nums` (`.num`).

## 4. Components

| Component | File | Notes |
|---|---|---|
| Line | `.line` in `base.css` | Grid `gutter / body / right`; `.cur` lights the gutter number |
| Statusline | `StatusLine.svelte` | Four tabs; counts next to results and watch |
| Sheet | `Sheet.svelte` | Bottom floating window; `full` for the picker; Back closes it |
| Picker | `Picker.svelte` | Search field, country header, recent places, "Cualquier lado" option |
| Calendar | `Calendar.svelte` | Month grids, Monday first, cells colored by thirds, ★ cheapest |
| TripLine | `TripLine.svelte` | Route, dates and nights, airline/stops/time, hotel, total and split |
| TripSheet | `TripSheet.svelte` | Source of each price, segments, official links, other hotels |
| Chips | `.chip` | Toggles; the on state gets a `●` and the accent border |
| Tags | `[turismocity]` `[aerolineas]` … `[estimado]` `[ejemplo]` | Where a price comes from, always visible |

## 5. Layout

One column, max 720 px. Winbar sticky at the top, statusline fixed at the bottom (hidden while
the keyboard is open), content padded for both safe areas.

## 6. Depth

Flat. Only sheets and toasts have a shadow (`--pop-shadow`); the backdrop dims the page.

## 7. Motion

Sheets rise (280 ms), toasts slide in, progress spinners turn. All of it goes to zero with
"reduce motion".

## 8. Touch

Targets ≥ 36 px (lines 46 px, buttons 40 px, the main Search 48 px). Steppers instead of number
keyboards for counts; `inputmode="numeric"` where a number is typed. Toasts dismiss with a swipe.

## 9. Do and don't

- Do label every price with its source. Don't show an estimate without `[estimado]`.
- Do keep the vim furniture where it shows data (gutter in Results, statusline). Don't bring it
  back to Search, and don't put vim jargon in labels ("Filtros", not ":set").
- Do use the syntax colors for meaning (codes in `--syn-num`, keys in `--syn-key`). Don't add
  colors outside `themes.css`.
