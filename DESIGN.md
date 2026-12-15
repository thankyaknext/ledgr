# LDGR design system

A calm, document-style workspace for the shop floor: big page titles, several **views** of the same data (table, board, gallery), soft bordered chips, hairline dividers and lots of white space. It's built for gloves and bad light first: touch never gets the compact density, and every status carries a label, not just a colour.

LDGR is its own product. Layout logic and mood follow document-workspace tools, but the details are deliberately different:
- tinted **icon tiles** instead of bare glyphs or emoji
- a 3 px **teal accent bar** under every title
- **bordered status chips** with a solid dot
- the shop-specific **Today strip**
- footers that show **shop numbers**
- an own palette, an own logo, and Lucide icons only

## Where things live

| What | Where |
|---|---|
| Tokens (colour, radius, type, density) | `app/globals.css`: `--sl-*` core tokens, `--ldgr-chip-*` chip palette, exposed to Tailwind with `@theme inline` |
| Which colour a value gets | `lib/chips.ts`: the only place that maps statuses, departments and roles to chip tones |
| Workspace components | `components/workspace/*` |
| Primitives (buttons, inputs, dialog, table cells) | `components/ui/*` |
| Theme and typography preference | `lib/theme.ts` (`sl.theme`, `sl.type` in localStorage; applied before first paint) |

Components never use raw hex values. The exceptions are places that can't read CSS variables: the `theme-color` meta tag, Leaflet vector colours and QR codes.

## Colour

### Core tokens (light → dark)

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#ffffff` | `#161514` | page |
| `surface` | `#f7f6f3` | `#1f1e1c` | sidebar, soft panels |
| `surface-2` | `#efede8` | `#2a2926` | active nav fill, pressed |
| `band` | `#f5f3ef` | `#1d1c1a` | faint band behind section headings and the Today strip |
| `hover` | `#f3f1ed` | `#22211f` | row and list hover |
| `border` | `#e7e4de` | `#2f2d2a` | hairlines (~9% ink) |
| `border-strong` | `#d9d6cf` | `#3e3c38` | dividers that matter, dashed "+ New" |
| `input` | `#928e86` | `#7d7a73` | input outlines (≥ 3:1) |
| `text` | `#1f1e1c` | `#ecebe8` | primary, 16.7:1 / 15.3:1 |
| `muted` | `#6b6862` | `#a8a49c` | secondary, ≥ 4.7:1 on every surface |
| `subtle` | `#716d66` | `#8f8b83` | tertiary and placeholders, ≥ 4.6:1 on every surface |
| `accent` | `#0f766e` | `#2dd4bf` | the signature teal: primary actions, active views, accent bar |
| `success` / `warning` / `danger` (+ `-soft`, `-strong`) | | | alerts and banners only |

### Chip palette

Nine hues. Each has `bg`, `fg` (text), `bd` (1 px border) and `dot`, in light and dark. Tailwind classes follow the pattern `bg-chip-teal-bg text-chip-teal-fg border-chip-teal-bd`. Chip text is ≥ 6:1 on its tint in light and ≥ 8:1 in dark. Dots are decorative, because a label always goes with them.

| Hue | Light bg / text | Dark bg / text |
|---|---|---|
| gray | `#efedea` / `#55514b` | `#2b2a27` / `#d2cec6` |
| teal | `#daf1eb` / `#0b5d55` | `#0f312c` / `#7fe0d0` |
| green | `#ddf2e2` / `#21643b` | `#132d1d` / `#8adea7` |
| blue | `#e0ebf9` / `#24538c` | `#14253a` / `#a0c6f3` |
| yellow | `#f9eec4` / `#6b5107` | `#2f2710` / `#eed57f` |
| orange | `#fde5d2` / `#87420f` | `#34220f` / `#f6b682` |
| red | `#fbe1de` / `#9a2e26` | `#371b19` / `#f5a49c` |
| pink | `#f9e2ed` / `#902f5c` | `#351b28` / `#f3a9ca` |
| purple | `#ebe4f8` / `#593a92` | `#261e3a` / `#c8b5f3` |

### Semantic map (`lib/chips.ts`)

| Meaning | Tone |
|---|---|
| Machine: Available / Crashed / Down for maintenance / Retired | green / red / orange / gray |
| Inspection: pass / near limit / out of tolerance | green / yellow / red |
| Checklist: checked / not checked / problem blocking / cleared | green / gray / red / teal |
| Check answers: OK / Topped up–Fixed / Problem | green / blue / red |
| Time entry: clocked in / closed / needs review / corrected | green / gray / yellow / blue |
| Work order: open / in progress / on hold / completed / cancelled | teal / blue / yellow / green / gray |
| Departments: Saw / Turning / Milling / Maintenance | orange / teal / purple / blue |
| Roles: owner / admin / supervisor / operator | purple / blue / teal / gray |
| Clock anomaly flags | orange |

## Type

The system UI stack (`Inter` if installed), with no web-font download. Tabular numerals (`.tabular`) for numbers that change or line up.

| Token | Size / line height | Use |
|---|---|---|
| `text-title` | 38px / 1.12, bold, tight tracking | page title on desktop |
| `text-title-sm` | 30px / 1.15 | page title on phones |
| `text-xl` | 22 / 30 | section headings |
| `text-lg` | 18 / 26 | sub-sections, card titles |
| `text-base` | 15 / 24 | body (line height 1.5) |
| `text-sm` | 14 / 21 | tables, labels |
| `text-[13px]` | 13 | column headers, Today strip |
| `text-xs` | 12 / 16 | chips, meta |
| `.smallcaps` | 11px, +0.08em tracking, uppercase | calculation footers, stat labels, nav group labels |

**Typewriter** (optional, Account → Appearance): headings (`h1`–`h3`) switch to the monospace stack through `--ldgr-font-heading`. Body text never changes. The default is Standard.

## Shape, space, elevation, motion

- **Radius:** 6 px small chips in dense rows · **8 px controls** (`rounded-md`) · **10 px cards, tables, tiles** (`rounded-lg`) · 14 px dialogs and cover (`rounded-xl`) · **full-round pills** (`rounded-full`).
- **Spacing:** a 4 px grid. Content max width 1120 px (`--ws-content-w`). Gutters are 16 px on phones and 40 px on desktop.
- **Elevation:** a 1 px border, no resting shadow. `shadow-lift` only on hover or focus of interactive cards. `shadow-pop` for menus, dialogs and toasts.
- **Motion:** colour and shadow transitions of 120–180 ms (`duration-150`). Everything respects `prefers-reduced-motion`.

## Density

- **Comfortable** is the default: rows ≥ 48 px and targets ≥ 44 px (`--ws-row-h: 48px`).
- **Compact** applies only with `(pointer: fine) and (min-width: 768px)`, i.e. a mouse on a wide screen: 36 px rows and 32 px nav items.
- A wide tablet with a touch screen stays comfortable. Gloves outrank density.

## Components (`components/workspace`)

| Component | What it is |
|---|---|
| `PageHeader` | Icon tile, title, optional description or bullet list with underlined links, optional `cover`, right-aligned actions, then the 3 px accent bar |
| `IconTile` | 44 px rounded square, tinted with a chip tone, holding a 22 px Lucide line icon (28 px `sm` variant) |
| `CoverBand` | Quiet SVG "turning lines" band. Dashboard and department landing pages only |
| `ViewTabs` | Routed icon + label tabs with a thin underline. Scrolls with an edge fade on phones. The URL keeps the view |
| `ViewPills` | Secondary switcher as rounded gray pills (Active · Completed · All) |
| `SectionHeading` | Icon, title and count, optionally on a faint `band` |
| `Chip`, `StatusChip`, `TagChips`, `PersonChip`, `CountBadge` | Property chips. Status always has a dot plus a label |
| `CalcFooter` | Small-caps footer: COMPLETE 78/100 · CHECKED 18/21 |
| `GhostAdd` | The muted "+ New" affordance, 44 px on touch, with an optional dashed card form |
| `PropertyHeader` | Column header with a tiny type icon |
| `DataTable` (+ `TableGroup`) | Hairline table with collapsible groups (count, calc footer). Becomes stacked row cards under 768 px |
| `RowGroup` | A group inside **one** table (`<DataTable bodies>`): one `<tbody>` per group with a header row (icon, name, count) and an optional calc-footer row. Used for work orders, saw/pieces logs, timesheet days, machines and tools |
| `Cell` props | `primary` = the card title on phones; `label` = the property name shown on phones; `more` = hidden behind the "More" toggle on phones (add a `MoreCell` at the end of the row) |
| `StickyActionBar` | Main page action (Log, Sign, Clock) pinned above the bottom tab bar on phones; static on desktop. Keep it one row. The page gets bottom scroll padding so fields are never hidden under it |
| `BoardView` | Columns with tinted header chips and counts, bordered cards, ghost "+ New", hidden-columns list. Scrolls inside its own container with snap points |
| `GalleryView` | Card grid with an optional dashed "+ New" card |
| `TwoColumnPage` | Narrow left column (quick actions, page links, headings on bands) plus a wide main column. On phones the left column becomes a horizontal action scroller |
| `TodayStrip` | The line under the top bar: date · clocked in · lathes checked · open problems |
| `DepartmentHeader` (`features/workspace`) | Department landing header: icon tile in the department's tone, cover band, then the department's sections as `ViewTabs` |

Typography setting: Account → Appearance → **Heading font** (Standard or Typewriter). Stored on the device in `localStorage` `sl.type`; the init script sets `data-type="typewriter"` on `<html>` before first paint. Only headings change.

Sign-in screens use `.auth-title` (bold title + the same short accent bar) inside a single card on the `band` background.

`components/ui/page-header` and `components/ui/tabs` (`LinkTabs`) re-export the workspace versions, so older imports keep working.

## Adding a new view to a data page

1. The data stays in the page's server component. A view only changes presentation, never queries or rules.
2. Add a `?view=` value and a `ViewTabs` entry (icon + label). The default view has no query string.
3. Render with `DataTable`, `BoardView` or `GalleryView`. Pick chip tones from `lib/chips.ts`, never inline.
4. Status changes inside a view use the existing form or action (a dropdown or menu). Boards have **no drag-only interactions**.
5. Check the view at 375 px: no page-level horizontal scroll, and targets ≥ 44 px.
6. Wide tables: pass `minWidth` (the scroll box then becomes a focusable, labelled region) and a `caption`. Mark less important cells `more` so the phone card shows about three properties.
7. Board stages that aren't stored (e.g. the work-order board's Saw / OP1 / OP2 / Done) are derived in a pure helper (`features/work-orders/stage.ts`), never saved.

## Accessibility

- WCAG AA contrast in both themes, checked with axe on every main page at 375 px and desktop (2026-12-15: 0 violations on 28 pages + sign-in, both widths, both themes).
- A control's accessible name always contains its visible text (WCAG 2.5.3), so voice control works.
- Visible 2 px focus outlines in `--sl-focus`.
- Every input has a label. A skip link, `aria-current` on views and nav, and `aria-live` on timers and results.
- The trend chart has a table alternative.
- Colour is never the only signal.
