# ShopLedger design system

Calm, white, document-like, and built for gloves and bad light: big targets, clear states, no decoration that doesn't carry meaning. Visually its own product (indigo accent, warm grays, own icon mark); it does not reuse any other product's palette, icons or patterns.

All tokens live in **`app/globals.css`** as CSS variables (`--sl-*`) and are exposed to Tailwind through `@theme inline` (e.g. `bg-surface`, `text-muted`, `border-border`, `bg-accent`). Change a variable and the whole app reskins. **Dark mode:** add a `[data-theme="dark"]` (or `prefers-color-scheme`) block that redefines the same `--sl-*` names. Components never use raw hex values.

## Color

| Token | Value | Use | Contrast on white |
|---|---|---|---|
| `--sl-canvas` | `#ffffff` | page background | — |
| `--sl-surface` | `#f7f6f3` | sidebar, table headers, soft panels | — |
| `--sl-surface-2` | `#efede8` | hover / pressed on surface | — |
| `--sl-border` | `#e7e4de` | decorative 1px lines | — |
| `--sl-border-strong` | `#d9d6cf` | secondary buttons, dividers that matter | — |
| `--sl-input-border` | `#928e86` | input outlines (≥ 3:1, WCAG 1.4.11) | 3.3:1 |
| `--sl-text` | `#1f1e1c` | primary text | 16.7:1 |
| `--sl-text-muted` | `#6b6862` | secondary text, labels | 5.5:1 |
| `--sl-text-subtle` | `#8c8981` | placeholders, decorative only | 3.5:1 |
| `--sl-accent` | `#3e43b0` (indigo) | primary actions, active nav, focus | 8.0:1 |
| `--sl-accent-soft` | `#eeeffb` | selected chips, tolerance band | — |
| `--sl-success` / `-soft` | `#2e7d4f` / `#edf6f0` | in tolerance, active, clocked in | 4.6:1 on soft |
| `--sl-warning` / `-soft` | `#93600a` / `#fbf3e4` | near limit, needs review | 4.9:1 on soft |
| `--sl-danger` / `-soft` | `#b3362e` / `#fbedeb` | out of tolerance, errors | 5.3:1 on soft |

Status colors are reserved for state and always come with an icon and/or label, never color alone.

## Type

System UI stack (`Inter` if installed, otherwise SF / Segoe / Roboto). No web-font download, so it's fast on patchy Wi-Fi. Tabular numerals (`.tabular`) for every number that changes or lines up.

| Step | Size / line height | Use |
|---|---|---|
| `text-xs` | 12 / 16 | meta, badges |
| `text-sm` | 14 / 20 | tables, labels, secondary |
| `text-base` | 15 / 24 | body |
| `text-lg` | 18 / 26 | section titles |
| `text-xl` | 22 / 30 | stat values |
| `text-2xl` | 28 / 36 | page titles |
| `text-3xl` | 36 / 42 | clock timer |

Inputs are 16px on touch devices to stop iOS zoom.

## Space, radius, elevation, motion

- 4px grid (Tailwind spacing). Page gutters 16px mobile, 32px desktop. Cards pad 16–20px.
- Radius: `--sl-radius-sm` 6px (badges, small buttons), `--sl-radius` 8px (inputs, buttons, cards), `--sl-radius-lg` 12px (rare).
- 1px low-contrast borders instead of shadows. A single soft shadow (`--sl-shadow-pop`) only on floating layers (menus, dialogs, toasts).
- Motion: 120ms color and width transitions only. Respects `prefers-reduced-motion`.

## Touch and layout

- Minimum target 44px; primary floor actions 48–64px (`Button size="xl"` = 64px for Clock in and Log).
- Numeric fields use `inputMode="decimal"` / `"numeric"` with the unit shown inside the field. Lengths accept fractions (`1-3/8`).
- Desktop: collapsible 248px sidebar (60px collapsed) + 52px top bar showing the organization and user menu.
- Mobile: bottom tab bar (Clock · Log · Orders · Menu, 64px plus safe area) and a slide-over menu.
- Empty states have one clear action. Skeletons while loading. Toasts confirm saves.

## Icons

[Lucide](https://lucide.dev), 16px in UI and 20–24px in the tab bar. No emoji as icons. The logo mark (`components/shell/logo.tsx`) is a simple original glyph: a ledger page with a cut circle.

## Accessibility

WCAG AA contrast (checked with axe on every main page at 375px and desktop). Visible 2px focus outlines in `--sl-focus`. Every input has a label (`Field` wires `aria-describedby` and `aria-invalid`). A skip link, ARIA combobox and listbox on the job picker, `aria-live` on timers and results, and a table alternative for the trend chart.
