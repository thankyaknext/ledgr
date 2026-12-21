# Project history

What was asked for and what was decided, in order. Newest last. (The original specification is summarised in `README.md` and `ASSUMPTIONS.md`.)

## 2026-11-24: Initial build (phases 0–9)
- Original spec: multi-tenant shop admin app. It covers:
  - email/password auth
  - a location-verified clock
  - Cutter, Turning (pieces, inserts, setups with one-tap reuse, shims, dimension tracker), Milling and Maintenance modules
  - RLS isolation, audit trail, PWA-lite
  - a white, document-style design
- Answers to the planning questions:
  - build a local Supabase
  - accent indigo (later changed to teal)
  - **imperial only**
  - **Alberta time** (`America/Edmonton`)
  - no pull requests, commits pushed to the branch
- Built and tested all phases: unit tests, the SQL RLS isolation suite and Playwright flows.

## 2026-11-24 → 11-30: Running it on Windows
- Fixes from real-world setup:
  - the Supabase CLI added as a dev dependency
  - PowerShell `.env.local` creation block
  - `npm install-scripts approve` for esbuild/supabase
  - don't run `npm audit fix --force` (it jumps Next.js to 16)
- The `db:fresh` script no longer regenerates `lib/database.types.ts`, which kept blocking `git pull`.

## 2026-12-03: CSR Machine Inc. becomes the real tenant
- Organization renamed to **CSR Machine Inc.**
- **"Cutter" renamed to "Saw"** everywhere (department key `saw`, route `/saw`); a migration moves existing data.
- Staff replaced with Robert Katana (CEO → owner), Jeffrey Penalba (Day Supervisor → supervisor) and Justin Brunner (Machinist → operator). Job titles added to memberships.
- Work orders replaced with **WO-1539**, Tryton Tool Services, 100 pcs, **Top Sub**. **Per-operation counters (OP1, OP2)** added, with seeded cut and OP1/OP2 production for Justin and Jeffrey.
- Geofence sites: **Lathe Bay** and **Milling Bay**.
  - The user said "square radius 70 m / 40 m"; later clarified as **70 × 70 m and 35 × 35 m** squares.
  - Square sites added (north-up). The editor takes squares as a side length.
- Part number confirmed: **M016328-01**.

## 2026-12-03: Clock-in from the shop desktop
- Problem: a desktop had ~500 m accuracy (no GPS).
- Added a **trusted shop network**: weak-GPS punches are accepted from the shop's public IP if plausible, and entries record `gps` or `shop_network`.
- Added device-specific "precise location" help, and stop waiting once the accuracy stops improving.

## 2026-12-03: Daily machine checklist (Turning)
- From the paper sheet: spindle oil, hydraulic oil, coolant, way lube, conveyor working, check slides, lights working, plus notes.
- Answers are OK, Topped up/Fixed, or Problem. Signed off by the operator and immutable.
- **Required before logging pieces** on that lathe.
- Then: **a Problem blocks the lathe until a supervisor clears it** with a note.

## 2026-12-03: Lathes L1–L21 and machine status
- The turning machine list came from a handwritten page.
- **Lathe board:** rounded tiles with a checklist circle and an **Available / Crashed / Down for maintenance** dropdown.
  - Anyone in the department can take a lathe out of service.
  - Only a supervisor returns it to Available.
  - Out-of-service lathes can't log pieces.

## 2026-12-03: Look and feel
- **Light/Dark/System widget**. Light-mode accent changed from indigo to **teal**; a full dark palette added. Both themes pass axe AA.

## 2026-12-03 → 12-04: Machine list corrections and hosting prep
- Added the **Manual Lathe**. Removed "Spectrum" from the L4/L5 names. **L13 = Cadet Twin Turret**. **L19 retired**. Saw 1 and Saw 2 = **Hyd-Mech SA23**.
- Spreadsheet mismatch for L20/L21 noted, not resolved.
- Hosting plan: Supabase (Canada Central) + Vercel + the user's own domain. Step-by-step guide in `docs/DEPLOY.md`.
- `npm run setup:shop -- .env.hosted` loads the real starting data and staff into a hosted project; it's safe to re-run.
- Explicit table grants migration, so hosted projects work with "auto-expose tables" off.

## 2026-12-04: More staff
- Added operators Zareef Rezai, Ibrahim Gumati, Wilbert Banugon, Udaypal Singh, Tyler Hann, Vinzent and Abobacker Shebani (saw, turning, milling).
- **Temporary password `fenix123`** for every account. Advice given: everyone changes it under Account. A forced first-login change was offered, not built.

## 2026-12-04: Two versions
- The user wanted a stable live version and a separate version for experimenting:
  - `experimental` branch = full app. Tag `v0.2-full` = commit `51a9c04`, the user's to push.
  - **Live trial** (`claude/nifty-dijkstra-7bjble`, deployed) = **checklist-only mode**: Turning → Lathes is the first tab and the landing page. Everything else is greyed out and redirects. Account stays on, and Admin stays on for admins.
  - One switch: `DEFAULT_MODE` in `lib/features.ts` or `NEXT_PUBLIC_SHOPLEDGER_MODE`.

## 2026-12-06: Trial mode reverted
- The user reported that after the branch split and checklist-only mode, the Lathes checklist was gone.
- At their request, both branches were reverted to the full app as of `51a9c04`. The trial-mode commits `20e15a3` and `52060bc` were undone with `git revert`, so history is kept.
- Likely local cause to check with the user: the local database missing the checklist and machine-status migrations (run `npx supabase migration up` or `npm run db:fresh`).

## 2026-12-06 → 12-10: Hosting
- **Supabase:** created project `ldgr` (ref `qdmteahpfolmmeqcuqax`), Data API on.
  - First `npx supabase db push` hit the local stack: `link` was skipped, and CLI v3 defaults to local.
  - Fixed with `npx supabase link --project-ref qdmteahpfolmmeqcuqax`, then `npx supabase db push --linked`. All tables and the `shop-photos` bucket are now in the hosted project.
- **Auth:**
  - Email template editing is locked without custom SMTP, so it was skipped. Staff use the temporary password.
  - Offered an admin "Set temporary password" button for forgotten passwords; no answer yet.
- **Domain:** the user owns **`ldgr.ca`** (Porkbun). App address **`https://app.ldgr.ca`**, via a CNAME `app` → Vercel's target. The `*` parking record stays.
- **Vercel:** project created with the five environment variables (pasted as `.env` text; the service-role key marked sensitive).
- Confirmed with the user: big changes are fine after hosting. Code auto-deploys; database changes need `npx supabase db push --linked` from their PC.
- Exported the full conversation as Markdown for the user on 2026-12-06 and 2026-12-10 (not stored in the repo).

## 2026-12-13: Set temporary password
- Added **Set temporary password** to the Edit dialog in Admin → Users (`features/admin/user-actions.ts` `setTemporaryPassword`, `TempPasswordSection` in `user-forms.tsx`).
  - Admins and the owner only; only the owner can reset an owner; not for yourself.
  - "Generate" makes a readable random password (e.g. `k7mpq-x3hra`); shown once on screen.
  - Written to `audit_log` on the membership row (reason "Temporary password set by an admin"); the password is never stored.
- No migration. New Playwright test: Robert resets Vinzent, the old password fails, the new one works.

## 2026-12-15: One branch
- At the user's request, only `claude/nifty-dijkstra-7bjble` is kept: the full app, everything enabled. `experimental` had identical code; it was removed locally, and the user deletes it on GitHub (the proxy blocks remote branch deletes).

## 2026-12-15: LDGR UI overhaul (visual only)
- Renamed to **LDGR** on screen and redesigned as a calm document-style workspace: big titles with a tinted icon tile and a 3 px teal accent bar, view tabs, grouped tables with small-caps calc footers, pastel status chips with a dot and border, boards and galleries, and a **Today strip** under the top bar (date · clocked in · lathes checked · open problems).
- New components in `components/workspace` (see `DESIGN.md`); chip colours mapped once in `lib/chips.ts`.
- Screens: Turning (Lathes tab first, and the Turning menu item opens it), checklist, pieces, saw log grouped by work order, Milling, Maintenance (table + board by type), Dashboard (two columns: quick actions + lathe checks, flagged items, my work, due soon), Work orders (grouped table with per-op footers + stage board), part and order pages, Clock, Timesheet (grouped by day), Who's in (person cards), Time review (queue + status board), Admin (users, machines table/gallery, sites gallery, tools grouped by lathe, settings), Account (Standard/Typewriter heading font), sign-in.
- Fixed along the way: the phone sticky "Log pieces" bar was covering form fields (now one row, plus scroll padding).
- **No migrations, no server or rule changes.** lint, typecheck, 56 unit/RLS tests, build and 15 Playwright tests all pass with no test edits. axe: 0 violations on 28 pages + sign-in at 375 px and 1366 px, light and dark; no horizontal scroll.
- Before/after screenshots: `docs/ui-overhaul/before/` and `docs/ui-overhaul/after/`. Audit and plan: `docs/ui-overhaul/AUDIT.md`.

## 2026-12-16: Daily sheet fold, traveler Phase 1
- Lathes page: on phones the daily sheet folds into one "Show the daily sheet · X of N checked" bar (open by default on past days).
- **Traveler Phase 1** (plan in `docs/traveler/PLAN.md`; user approved with a change: pre-cut material can skip the saw). Database only, switched off by default:
  - migration `20261216001600_traveler.sql`: `requires_saw` / `requires_milling` on work orders, traveler settings, a new **Shipping & receiving** department, `travelers` (one per work order, QR id + token version), append-only `traveler_events`, and RPCs `traveler_scan`, `traveler_state`, `traveler_open`, `traveler_print_link`
  - shared route rules in `features/traveler/route.ts`; the SQL mirrors them and a test compares both on 300 random histories
  - tests: `tests/unit/traveler-route.test.ts`, `supabase/tests/traveler.sql` (append-only, server time, idempotency, permissions, tokens, isolation), RLS isolation now covers the two new tables
- **Needs `npx supabase db push --linked`** on the hosted database.

## 2026-12-16: Traveler Phase 2 (scan page)
- `/t/<id>`: the traveler page on a phone.
  - It shows where the job is and the step you can confirm, with the fields that step needs and one big Confirm button.
  - It also shows the route with piece counts, the OP1/OP2 machining counters, and the full history; exceptions are marked.
  - Supervisors get a "Supervisor action" dialog to close short, undo or override, each with a reason.
  - Each confirm carries a one-time id, so a retry after a dropped connection saves once.
- Admin → Settings → **Traveler** (on/off, clock-in, heat/lot, carrier/tracking). The work order form has **Pre-cut material** and **Goes to milling**. The work order page has a **Traveler** button while the traveler is on.
- Rule fixes, found while testing on WO-1539, in migration `20261217001700_traveler_target.sql`:
  - saw logs made before the traveler reached the saw no longer open later steps
  - after a step is closed short, later steps only need that many pieces
- Tests: 86 unit/DB, 17 Playwright (2 new). axe shows 0 violations on the traveler page at 375 and 1366 px, light and dark.
- **Needs `npx supabase db push --linked`** (one new migration).

## 2026-12-16: Traveler Phase 3 (QR generator and printing)
- `/t/<id>/print` (supervisors), opened from **Print / QR** on the traveler and work order pages.
  - **Traveler sheet:** letter size, black and white, QR top-right with the 8-character id, and the route with paper-backup boxes for pieces, initials and date.
  - **QR stickers:** 6 per page, for the shop's existing paper sheets.
  - PNG/SVG download, **Replace QR** (old printouts then show "replaced"), and a QR size setting.
- The QR was checked with a decoder: it reads back as the exact link.
- Planned next (user's request): upload the shop's own work-order sheets and stamp the QR on automatically (`docs/traveler/PLAN.md` §9).
- No new migration.

## 2026-12-21: Customer drawings with the header and QR (traveler §9)
- From two sample sheets: the shop prints the customer's drawing, writes QTY / WO# / PO# and Material Grade / Size / Heat # by hand at the top, and stamps ORIGINAL. User chose the "header gap" placement (drawing full size), confirmed the M-number is the PO number and that customers email PDFs, and asked for the header to be filled in automatically.
- Built: PO # on work orders, Material size on parts, PDF upload on the work order page, **Print with QR** that stamps the header + 0.8 in QR on page 1 (`features/traveler/stamp.ts`, pdf-lib), a blank-margin check in the browser (pdfjs-dist) with a "band above the drawing" fallback.
- Migration `20261221001800_work_order_sheets.sql` (table, bucket, policies). **Needs `npx supabase db push --linked`.**
- Tests: 91 unit/DB (5 new for stamping), 19 Playwright (1 new: upload, print, operator refused).

## 2026-12-21: New work order from a drawing (text only)
- User asked for the header to fill itself in from the drawing. Offered AI reading (paid) or free text-only reading; **the user chose free text-only**. Don't add AI or OCR unless asked.
- `/orders/from-drawing`: reads the drawing and an optional PO in the browser (pdfjs-dist), fills in the form, a person checks it, then it creates the work order + part and saves the drawing. Parser: `features/work-orders/drawing-text.ts` (label → value, left blank when unsure). The PO isn't stored.
- Uploading to an existing work order offers to fill in its blank fields only.
- Fixed: Edit dialogs on work orders and parts showed the values from page load, so saving could undo a change made since.
- The two sample sheets are scans: nothing can be read from them. Not yet tried on a real customer PDF with text.
- Tests: 103 unit/DB, 21 Playwright. No migration.

## Open items
- Finish hosting: DNS valid, first-run `/setup`, `setup:shop`, trusted network (`docs/DEPLOY.md`). Then mark it live in `CLAUDE.md`.
- WO-1539: the real drawing part number (M016328-01 is the PO #).
- Resolve L20/L21 models and whether to add the Manual Mill; add the real mills.
- Real email addresses for staff, and custom SMTP for invites and resets.
- Optional: force a password change at first sign-in; a separate Supabase project for Vercel previews.
