# LDGR UI overhaul: Phase 1 audit and plan

Date: 2026-12-15. Scope: visual and interaction overhaul plus the rename ShopLedger → LDGR. No changes to migrations, server actions, RLS, RPCs, validation or business rules.

"Before" screenshots: `docs/ui-overhaul/before/` (17 screens × 375 px / 1366 px × light / dark = 68 images). No page scrolls horizontally at 375 px today.

## 1. Inventory

### Pages (36)
| Area | Routes | Current pattern |
|---|---|---|
| Auth | `/`, `/forgot-password`, `/reset-password`, `/setup`, `/no-access` | Centered card, wordmark, no `PageHeader` |
| Kiosk | `/kiosk` | Full-screen rotating code (left alone apart from tokens and name) |
| Home | `/dashboard` | Greeting, clock card, 4 stat cards, 2 banners, 4 quick-action cards, recent jobs, due soon |
| Time | `/clock`, `/timesheet`, `/team`, `/review` | `PageHeader` + cards and tables |
| Orders | `/orders`, `/orders/[id]`, `/parts/[id]` | Card list with progress bar, detail pages with stage bars |
| Saw | `/saw`, `/saw/history` | Shared `department-page` (log form + tabs), no `PageHeader` |
| Turning | `/turning` (Pieces), `/turning/checklist` (Lathes), `/checklist/[machineId]`, `tools`, `tools/[id]`, `setups`, `setups/new`, `setups/[id]`, `shims`, `inspection`, `inspection/new`, `inspection/[id]`, `inspection/plan`, `inspection/trend` | `LinkTabs` row: Pieces · Lathes · Tools & inserts · Setups · Shims · Inspection |
| Milling | `/milling` | Shared department page + "being designed" empty state |
| Maintenance | `/maintenance` | Log form + history table |
| Admin | `/admin/users`, `sites`, `sites/[id]`, `machines`, `tools`, `settings` | `PageHeader` + tables and forms |
| Account | `/account` | Profile and password forms |

### Shared components today
- `components/ui`: badge, button, card, dialog, dropdown-menu, empty-state, field, form-alert, input, page-header, password-input, progress, skeleton, stat, switch, table, tabs (`LinkTabs`).
- `components/shell`: app-shell (sidebar, top bar, bottom tab bar, slide-over), logo, nav-config, theme-toggle.
- Feature components: 37 files across admin, maintenance, production, time-clock, turning, work-orders.

### Hard-coded styles
The token system is already in good shape: every colour is a `--sl-*` variable in `app/globals.css`, so the reskin can be done centrally. Exceptions:
- **Raw hex in TSX (4 files):**
  - `app/layout.tsx` and `components/shell/theme-toggle.tsx`: the `theme-color` meta tags, which can't read CSS vars.
  - `features/admin/components/site-map.tsx`: Leaflet vector colours.
  - `kiosk-display.tsx`: QR colours.
  - These are legitimate exceptions. They'll be routed through a small `lib/palette.ts` so they stay in sync with the tokens.
- **Arbitrary values:** about 15 occurrences, mostly layout heights (map, chart, dialog). Font sizes `text-[11px]` and `text-[15px]` move into the type scale.
- **Ad hoc card/border markup:** about 60 places, built from repeated `rounded-lg border …` blocks. The worst are:
  - `production-log-form.tsx` (10)
  - `dashboard/page.tsx` (7)
  - `inspection/page.tsx` (5)
  - `clock-card.tsx` (4)
  - `parts/[id]` (4)

  These are the main things to replace with the new shared components.
- **Status colour logic is scattered** across `time-clock/status-badge.tsx`, `work-orders/status-badge.tsx`, `lathe-board.tsx`, `check-cell.tsx` and `inspection-review.tsx`. It will be centralised in one `lib/chips.ts` semantic map.
- **Four pages build their own header** instead of using `PageHeader`: `/turning`, `/saw`, `/saw/history`, `/milling`.

### What already matches the target
- Warm grays, hairline borders, the teal accent, and the Light/Dark/System widget.
- `@media (pointer: coarse)` already enlarges inputs.
- Tables already scroll inside `TableWrap`.

## 2. Plan

### Phase 2: Foundation
- **`DESIGN.md` rewritten first.** It will cover the new type scale (title 36–40 / 30 mobile, section 22–24, body 15, labels 12–13, footers 11 small caps) and the new radius scale (cards 10, controls 8, pills full).
- **Chip palette:** 9 hues (gray, teal, green, blue, yellow, orange, red, pink, purple), each with bg, text, border and dot, in light and dark. Hues and names are my own (`--ldgr-chip-*`). Each pairing is checked for AA contrast with a script.
- **One semantic map, `lib/chips.ts`:**
  - Machine status: Available green, Crashed red, Down orange, Retired gray.
  - Inspection: pass green, near yellow, fail red.
  - Checklist: signed green, not done gray, blocked red.
  - Departments: Saw orange, Turning teal, Milling purple, Maintenance blue.
  - Clock flags and work-order status.
- **Density:** compact rows (32–36 px) only for `(pointer: fine) and (min-width: 768px)`. Everything else is comfortable (≥ 48 px rows, ≥ 44 px targets).
- **New components in `components/workspace/`:**
  - PageHeader (icon tile, title, accent bar, description, actions, optional cover)
  - ViewTabs and ViewPills
  - Chip, StatusChip, TagChip, PersonChip, CountBadge
  - CalcFooter, GhostAdd, PropertyHeader
  - TodayStrip
- **App shell restyle:** quiet sidebar, soft-fill active item, Today strip under the top bar.
- **Rename to LDGR:** `APP_NAME`, manifest, titles, email templates, docs.
  - Internal identifiers stay unchanged (`--sl-*` CSS variables, the `sl.theme` storage key, the package name). Renaming the storage key would silently reset everyone's theme choice.

### Phase 3: Data views
- **DataTable:** groups, sticky header, calc footer, and a stacked-card form under 768 px or on coarse pointers.
- **BoardView:** columns scroll horizontally inside their own container with snap points, plus a hidden-columns list.
- **GalleryView:** card grid with a dashed "+ New" card.
- **TwoColumnPage:** narrow left column plus a wide main column.
- **Server-rendered by default,** with small client islands for collapsing and view switching. The view is kept in the URL (`?view=board`) so a refresh keeps it.

### Phase 4: Screens
Order:
1. Turning: Lathes first, then Checklist.
2. Dashboard.
3. Work orders and parts.
4. Saw.
5. The remaining Turning tabs.
6. Clock and time screens.
7. Admin.
8. Login and Account.

### Phase 5: Polish
- empty states and skeletons
- cover band (my own CSS/SVG "turning lines" pattern, dashboard and department pages only)
- the Standard/Typewriter setting
- the TOC rail, only if it earns its place

### Phase 6: Verification
Run:
- lint, typecheck, unit + RLS tests, build, and the e2e suite
- axe at 375 / 1366 in both themes
- an overflow check

Save "after" screenshots in `docs/ui-overhaul/after/`.

### Phase 7: Docs
Update `DESIGN.md` (tokens, components, how to add a view), `CLAUDE.md` and `docs/HISTORY.md`.

## 3. Conflicts between the references and shop-floor use, and how I resolve them

| Reference pattern | Problem on the floor | Resolution |
|---|---|---|
| About 30 px table rows | Too small for gloves | Compact rows only for a mouse on desktop. Touch and < 768 px get ≥ 48 px rows and 44 px targets. |
| Drag cards between board columns | Drag is unreliable with gloves and invisible to keyboards | No drag in v1. Every status change stays a dropdown or menu, exactly where it's allowed today (lathe status, review actions). Boards are a read-and-tap view. |
| Muted pastel chips | Wash out under bright shop lights | Stronger tint, a 1 px same-hue border and a solid dot (your signature), checked at AA. |
| Wide grouped tables | Horizontal scroll on phones | Scroll stays inside the table container. Under 768 px, rows become stacked cards with 3 key properties and an expand. |
| Typewriter title font | Lower legibility | An optional per-device setting, off by default. Body text is never monospaced. |
| Cover images in galleries | No image data exists, and they cost load time | An icon tile plus chips instead of images. Setup photos remain the only real images. |
| Page-level secondary switchers (Backlog/Archive) | — | Used only where data already splits that way (Active / Completed / All work orders, Open / Closed review). |

## 4. Data limits (nothing will be added to the database)
- **Today strip, "who is clocked in":** RLS lets only supervisors and up read other people's time entries.
  - Supervisors and up see "4 clocked in".
  - Operators see their own state ("You're clocked in since 6:52").
  - Lathe check counts and open problems are visible to everyone (`machine_checks` is readable by all members).
- **Work-order board by stage (Saw · OP1 · OP2 · Done):** computed from the existing per-operation counters. A work order sits in the first stage that hasn't reached its quantity. Nothing is stored.
- **Time review board by status:** uses the existing `status` column (needs review / corrected / closed / open).
- **Maintenance board by type:** uses the existing `type`.
- **Gallery covers:** none exist (see above).

## 5. Open questions
1. **Checklist (trial) mode no longer exists.** It was reverted on 2026-12-06 at your request, and `CLAUDE.md` says not to bring it back unless asked. I'll design for the full app only, unless you want the trial mode rebuilt.
2. **Reference images:** none came through with this message. I'm working from your written description. If you send the three images, I'll check the details against them.
3. **Name:** "LDGR" will appear in the sidebar, sign-in page, browser tab, home-screen icon label and emails. The icon mark gets redrawn to suit the new name. The domain `app.ldgr.ca` already matches.
