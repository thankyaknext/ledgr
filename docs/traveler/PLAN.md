# Traveler system: Phase 0 discovery and plan

Status: **approved 2026-12-16; Phases 1–3 done; uploaded sheets (§9) done 2026-12-21.**
Spec: "Master prompt: Add a Traveler System (QR scan-event tracking)", received 2026-12-16.
The spec's references to an experimental branch and a live checklist-only trial are out of date: there is one branch and no trial mode.

## 1. What the repo has today (discovery)

| Area | What exists | Where |
|---|---|---|
| Tenants | `organizations`; every table has `organization_id` and composite FKs `(organization_id, id)` | `supabase/migrations/20261124000100_core.sql` |
| Roles | One role per membership: `operator < supervisor < admin < owner` (`app_role` enum). What a person may *do* also depends on **departments** (`membership_departments`: saw, turning, milling, maintenance). Admin/owner see all departments | `core.sql`, `lib/auth/roles.ts` |
| RLS | Every table has RLS through `app.*` SECURITY DEFINER helpers that read `memberships` live. `supabase/tests/rls_isolation.sql` finds every table with `organization_id` automatically and proves company A can't see company B | `core.sql`, `supabase/tests/` |
| Server time | Guard triggers overwrite `user_id := auth.uid()` and timestamps with `now()`; clients can't forge who/when | `production.sql` (`app.production_log_guard`) |
| Retry-safe writes | `production_logs.idempotency_key` with `unique (organization_id, idempotency_key)`; RPC `log_production(p jsonb)` returns the existing row on a repeat | `production_rpc.sql`, `csr_updates.sql` |
| Edits | Audit trail (`audit_log`), soft deletes, edits need a reason (`update_record`, `soft_delete_record`) | `edits_with_reason.sql` |
| Work orders | `work_orders`: number, customer, due date, status, quantity. `parts`: part number, **revision**, material, quantity, operations (OP1, OP2…). A work order can hold several parts | `production.sql`, `csr_updates.sql` |
| Saw data | Saw logs are `production_logs` (department `saw`) + `cut_details` (shape, dimensions, length, grade, **heat/lot**), in inches | same |
| Turning progress | Per-part stage counters (Saw, OP1, OP2) from `part_progress` / `part_operation_progress` | `features/work-orders/progress.ts` |
| Module switch | No feature flags (trial mode was removed on 2026-12-06). Departments have an `enabled` column, and org-wide settings live in `org_settings` | `core.sql` |
| Tests | `npm test` (Vitest unit + the RLS SQL tests), `npx playwright test` (15 end-to-end). Before this work: **56 unit/RLS passed, 15 e2e passed** (2026-12-16) | `tests/unit`, `supabase/tests`, `tests/e2e` |

## 2. What I will reuse

- **Work orders and parts.** The traveler hangs off the existing work order. Customer and due date already exist, and the revision is on the part.
- **Saw logs** for step 2b, so cut counts are typed in once (see §5.3).
- **Turning counters** (OP1/OP2), shown on the traveler and not duplicated.
- **Role levels plus departments** for permissions (§4).
- **Existing write patterns:** the idempotency pattern, the server-time guard trigger, the RLS helpers, `audit_log`, and the LDGR components (`PageHeader`, `ViewTabs`, `DataTable`/`RowGroup`, `BoardView`, chips, `CalcFooter`, `StickyActionBar`).

## 3. What is new

### Migrations

All migrations only add things: nothing is dropped or rewritten, and existing work orders keep working.

1. **`…_traveler.sql`**
   - `work_orders.requires_milling boolean not null default false`.
   - `org_settings` columns:
     - `traveler_enabled` (default **false**)
     - `traveler_stuck_hours` (default 24)
     - `traveler_qr_size_in` (default 1.5, minimum 1.0)
     - `traveler_require_heat_lot` (default false)
     - `traveler_require_carrier` (default false)
     - `traveler_require_clock_in` (default **false**)
   - Enums:
     - `traveler_step`: `material_received`, `released_to_saw`, `cut_complete`, `ready_at_workstation`, `received_at_milling`, `received_for_shipping`, `shipped`
     - `traveler_event_kind`: `confirm`, `close_step`, `override`, `reverse`
     - `traveler_source`: `traveler_qr`, `station_qr`, `manual`
   - **`travelers`** table, one per work order:
     - `short_id`: 8 characters, random, globally unique
     - `token_hash`: SHA-256 of a 128-bit random token; the token itself is never stored
     - `token_rotated_at`
     - a nullable `station` hook so station QR codes can be added later without a migration
   - **`traveler_events`** table, append-only:
     - who/when: `id`, `organization_id`, `work_order_id`, `user_id` (server-set), `occurred_at` (server `now()`)
     - step data: `step`, `kind`, `quantity`, `scrap_quantity`, `machine_id` / `location`, `heat_lot`, `material_qty_text`, `condition`, `supplier`
     - shipping: `carrier`, `tracking_number`, `ship_date`
     - notes and exceptions: `comment`, `exception_reason`
     - idempotency and links: `client_event_id` (unique per company), `source`, `station`, `production_log_id` (link to a saw log)
   - **Append-only enforcement:**
     - `UPDATE` and `DELETE` privileges are revoked for app roles
     - a trigger raises an error on any update or delete, even for the table owner path used by the app
     - RLS: members of the company can read; inserts only go through the RPC
   - **RPCs** (SECURITY DEFINER):
     - `traveler_scan(p jsonb)`. Checks:
       - module enabled
       - membership and role/department for the step
       - the transition is valid
       - quantities fit
       - required fields (heat/lot, carrier) per the settings
       - clock-in, if that setting is on

       It sets server time and returns the existing event on a repeated `client_event_id`.
     - `traveler_open(p_short_id, p_token)`: returns the work order and whether the printed token is valid, current, or replaced.
     - `traveler_issue(p_work_order)` / `traveler_rotate_token(p_work_order)`: supervisor and up. Rotation invalidates old printouts and is logged in `audit_log`.
     - `app.traveler_allowed_next(...)`: the transition table in SQL (§5.1).
   - New department row **`shipping`** ("Shipping & receiving"), a permission group only (see question 1). Added for existing companies and in `init_organization_defaults`.
2. No enum `ADD VALUE` is needed, because all the enums are new. This is a single migration file.

**Hosted:** after Phase 1 merges, you run `npx supabase db push --linked` once. The module is **off by default**, so the shop sees no change until an admin turns it on.

### Screens

| # | Screen | Route |
|---|---|---|
| 1 | Traveler page (scan landing): header, step progress strip, the one allowed next action as a big confirm button in a sticky bar, Turning OP1/OP2 progress, event history | `/t/[shortId]` |
| 2 | Printable traveler (letter, black and white, QR top-right, route checklist with blank sign-off boxes, lot/heat line) + material tag | `/t/[shortId]/print`, `/t/[shortId]/print?tag=1` |
| 3 | Work orders: a new **Traveler** view tab (step chips, filters for step / due / stuck) and a **board by current step**. The order page gets "Traveler" and "Print" buttons | `/orders?view=traveler`, `/orders/[id]` |
| 4 | Supervisor review: overrides, backward moves, quantity discrepancies, stuck jobs. Added as an **Exceptions** view on Work orders, visible to supervisors | `/orders?view=exceptions` |
| 5 | Settings: a **Traveler** section in Admin → Settings | `/admin/settings` |

### Tests

- **Vitest:** every valid and invalid transition, with and without milling. Partial-quantity rules. The TS table is cross-checked against the SQL function so the two can never drift.
- **SQL tests** (`supabase/tests/traveler.sql`, run by `npm test`):
  - append-only (update and delete fail)
  - tenant isolation (the existing auto-discovery picks up the new tables too)
  - roles, e.g. a saw operator can't mark a job shipped
  - idempotent retry: the same `client_event_id` creates one event
  - token valid / replaced / wrong company
  - `occurred_at` is server time even if the client sends one
- **Playwright:** the traveler page shows the right next action (or the right "why not" message) for a saw operator, shipping, and a supervisor. Scan → login → back to the same traveler. The print page renders the QR.

## 4. Roles: mapping to what exists

There are no "receiving", "shipping clerk" or "material handler" roles. The app uses role level + department, so:

| Step | Who can confirm |
|---|---|
| 1 Material received | Department **Shipping & receiving** (new) |
| 2a Released to saw, 2b Cut complete | Department **Saw** |
| 3 Ready at workstation | Any operator in Saw, Turning or Milling (material handlers are operators) |
| 4 Received at milling | Department **Milling** (only if the work order requires milling) |
| 5 Received for shipping, 6 Shipped | Department **Shipping & receiving** |
| Overrides, backward moves, closing a step short | **Supervisor, admin, owner**, with a written reason |

Supervisors and up can also confirm any step. All of this is enforced in `traveler_scan`, not only hidden in the UI.

## 5. Design decisions (my recommendations)

### 5.1 State machine
One typed transition table (`features/traveler/route.ts`) plus the same table in SQL. The route is 1 → 2a → 2b → 3 → (4 if milling) → 5 → 6. Current status is **derived from events**: a database view `traveler_status`, with no stored free-text status. The server refuses:
- shipped before received for shipping
- milling when milling isn't required
- any skipped step

### 5.2 Partial quantities: "flow" model (no big model change)
Each step keeps a running total of pieces from its events.
- The next step opens as soon as the previous step has *some* pieces.
- A step's total can never exceed the previous step's total. You can't ship 50 if only 40 were received for shipping.
- A step is **done** when its total reaches the order quantity, or when a supervisor closes it short with a reason.

The traveler then reads like this: `Received for shipping 60 of 100 · Shipped 40 of 100`. This fits the spec's "keep the step open until complete" and needs only the event table.

### 5.3 Step 2b (cutting) uses the Saw log, so numbers are entered once
The cut count shown on the traveler **is** the saw production total for that work order, whether it was logged:
- on the Saw page, or
- from the traveler's "Log a cut" button, which opens the existing saw form pre-filled with the job and dimensions.

"Cutting finished" is a separate confirm that records **scrap quantity** (new, kept on the event) and closes the step. Dimensions stay in inches (the shop's unit setting).

### 5.4 Step 1 quantity is material, not pieces
Received material is usually bars or feet, not finished pieces. Step 1 records it as text with a number, e.g. "12 bars × 12 ft", plus heat/lot, supplier and condition. It is not compared with piece counts. Piece counting starts at the saw (2b).

### 5.5 Turning
**No separate turning scan in v1** (recommended). The traveler shows the existing OP1/OP2 counters and links to Turning. A supervisor review row flags a discrepancy if more pieces are received for shipping than came off the last operation.

### 5.6 QR codes
- The URL is `https://app.ldgr.ca/t/<short_id>?k=<token>`. It carries no job data and no personal data.
- QR codes are generated on the server as SVG with the `qrcode` npm package, using error correction **Q** (25%) for oily or worn prints. Printed size comes from settings (default 1.5 in).
- A scan never grants access by itself: you still need to be signed in and a member of that company. Not signed in → sign in → back to the same traveler.
- A **replaced or wrong token** (an old printout) opens the page with a yellow "This printout was replaced — use the newest one" banner and **no action buttons**.
- Opening the traveler from inside the app needs no token.

### 5.7 Module switch
`org_settings.traveler_enabled`, off by default, toggled in Admin → Settings → Traveler. While it is off:
- the routes show "The traveler isn't turned on for this shop"
- the scan RPC refuses
- nothing else in the app changes

This is a per-company setting asked for by the spec, not a return of the old trial-mode switch.

### 5.8 Other settings and safeguards
- **Clock-in:** off by default (setting). No location is collected on traveler scans.
- **Errors:** a scan that fails to save shows a clear error. Success is only shown after the server confirms.

## 6. Open questions for you

**Answered 2026-12-16:** 1, 2 and 4 as recommended. 3: free text for raw material, **plus** a per-work-order **"Pre-cut"** option (`requires_saw = false`): the material arrives already cut, the two saw steps are skipped, and step 1 then counts **pieces** (blanks), which cap the next step. Received blanks have no upper limit (spares may arrive).


1. **Who receives material and who ships?** I propose a new department, **"Shipping & receiving"**, that you tick for those people in Admin → Users. (Supervisors can always do it.) Or should only supervisors do steps 1, 5 and 6 for now?
2. **Partial flow (§5.2):** is it OK to ship part of an order (e.g. 40 of 100) while the rest is still being machined?
3. **Step 1 quantity (§5.4):** free text like "12 bars × 12 ft", or always a count of bars?
4. **Work orders with several parts:** the spec makes one traveler per *work order*. CSR's work orders so far have one part each (WO-1539 = Top Sub). One traveler per work order showing all its parts is fine for now. Should a multi-part order ever need separate travelers per part?

## 7. Flags (things the spec asked me to raise)

- **Conflicts with the repo:**
  - no receiving/shipping roles (handled by a department, §4)
  - no module-flag mechanism (a new org setting, §5.7)
  - the revision is on the part, not the work order
  - "Cutter" is now called **Saw**
- **Changes to the live app:** the migration only adds things, and the module is off by default. Vercel previews share the live database (noted in `CLAUDE.md`), so the migration should be pushed only when Phase 1 is approved.
- **Sign-in for scanning:**
  - Staff sign in with placeholder `@csrmachine.test` addresses and the shared temporary password `fenix123`. Scanning works with them, but a shared password means anyone can scan as anyone. Ask each person to change their password (Account → Password) before the traveler goes live.
  - Phones stay signed in, so a scan opens straight to the traveler.
- **What a scan proves:** a scan proves someone signed in tapped Confirm at that time. It does not prove the parts are physically there or the count is right. This note goes in the README.

## 8. Phases (after approval)

1. **Phase 1 (done 2026-12-16).** Migration, state machine (TS + SQL), RPCs, RLS and all tests. Show passing tests. You run `db push`.
2. **Phase 2 (done 2026-12-16).** Traveler page and scan flow, behind the switch. Also: the on/off switch and the two requirement settings in Admin → Settings, and Pre-cut / Goes to milling on the work order form (both brought forward from Phase 4 so Phase 2 can be tried).
3. **Phase 3 (done 2026-12-16).** QR generator and printing: `/t/<id>/print` (supervisors). Includes a letter traveler sheet (black and white, QR top-right, paper-backup boxes) and a sheet of 6 QR stickers for existing paper work-order sheets and material tags. Also PNG/SVG download, Replace QR, and a QR size setting.
4. **Phase 4.** Work-order traveler view and board, supervisor exceptions, settings.
5. **Phase 5.** Station QR codes, only when you ask.

After each phase:
- what changed
- files touched
- assumptions
- exact phone-test steps

## 9. Uploaded work-order sheets with the header and QR added (requested 2026-12-16, built 2026-12-21)

**As built (user's choices 2026-12-21: option 1 below, header gap; the M-number is the PO number; customers email PDFs; the app fills in the header):**
- Work order page → **Work order sheet** (supervisors, traveler on): upload the customer's PDF. Stored privately in bucket `work-order-sheets` under `<org>/work-orders/<wo>/`; table `work_order_sheets` (migration `20261221001800_work_order_sheets.sql`). The upload is never changed; removing a sheet is a soft delete.
- **Print with QR** (`/api/work-orders/<id>/sheets/<sheetId>`, supervisors) stamps page 1 on every print (`features/traveler/stamp.ts`): QTY / WO# / PO# on the left, the 0.8 in QR + 8-character id in the gap, Material Grade / Material Size / Heat # on the right, in the same places CSR writes them by hand. Values come from the work order, its parts, and the latest heat # (traveler receiving, else Saw logs). Because it's made on each print, a replaced QR or a new heat # shows up automatically.
- Layout is designed on letter landscape and scaled to the page width, so printed fit-to-letter the QR is 0.8 in.
- **Blank check:** on upload the browser renders page 1 (pdfjs-dist) and looks for ink in the header areas (`features/traveler/sheet-layout.ts`). Clear → header goes in the top margin (drawing full size). Not clear → the app suggests **a band above the drawing** (page gets taller, nothing covered). The supervisor can switch either way at any time.
- New fields: **PO #** on work orders (`po_number`), **Material size** on parts (`material_size`).

The original plan, kept for the record:

The user wants to upload the shop's own work-order sheets later and have each one's QR code added automatically. How it would work:

1. **Upload.** On the work order page, a supervisor uploads the sheet as a PDF, or as a phone photo that gets turned into a PDF. It's stored privately in Supabase Storage under the company's folder, using the same rules as setup photos.
2. **Stamp.** The server adds the traveler QR, its 8-character id and the work order number into a corner of page 1, using `pdf-lib`. The original upload is kept, and the stamped copy is made from it. Users can't edit either.
3. **Replace QR.** When the QR is replaced, the stamped copy is made again, so the newest printout always matches.
4. **Print.** "Print work-order sheet" opens the stamped PDF.

Already built for this:
- `features/traveler/qr.ts` (`qrSvg`, `travelerLink`) makes the same code the print page uses.
- The QR holds no job data, so stamping it on an outside document is safe.

To decide when it's built:
- Where the sheets come from: a PDF exported from other software, or scans/photos?
- Which corner is always blank on the shop's sheet? A sample sheet would settle this.
- One sheet per work order, or several pages?

It will need one migration (a table for uploaded sheets) and a storage bucket rule.

### 9.1 What the shop's sheets look like (two samples, 2026-12-21)

- **What a sheet is.** Each "work-order sheet" is the **customer's engineering drawing**, printed in landscape, one page ("Sheet 1 of 1"). CSR handwrites a header on it (QTY, WO#, PO#, Material Grade, Material Size, Heat #) and stamps it "ORIGINAL". It's then scanned to PDF.
- **Layouts differ by customer.** On one sample the bottom-left is blank; on the other it holds a NOTES box with a machining instruction. A "blank corner" placement covered that note in a mock-up, so **placing the QR on the drawing is unsafe**.
- **Recommended: a side column.** The page becomes US letter landscape. The drawing is shrunk to about 83% on the left, and a 1.7 in column on the right holds the QR, the work order number and the 8-character id. Nothing on the drawing is ever covered. Drawings already say "do not scale", so the smaller size doesn't change how they're read.
- **Full-size options (no shrinking)**, mocked up 2026-12-21 at the user's request:
  1. **Header band:** a 0.8 in QR in the blank gap of CSR's own handwritten header, between the QTY/WO#/PO# box and the ORIGINAL stamp. It fits on both samples, and a decoder reads it at 150 dpi. Risk: that spot must stay clear when the header is written and stamped. The app would check the spot is blank before stamping and warn if it isn't.
  2. **Legal paper (8.5 × 14 in) landscape:** the drawing at full letter size, plus a 1.6 in QR column in the extra 3 inches. Needs a printer tray with legal paper.
  3. **Back page:** the drawing is untouched on page 1 and the QR plus route is on page 2, or on the back when printed double-sided.
  4. **Sticker:** the existing QR sticker sheet (Phase 3), stuck on by hand. It works today.
- **Optional:** the column could also print QTY, WO#, PO#, material grade and size from the work order, and the heat # once "Material received" records it, replacing the handwriting.
- **Data question:** the M-number written in the **PO#** box (for example M011707-03) has the same format as what the app stores as WO-1539's *part number* (M016328-01). The drawings carry their own part numbers (for example M601-56-610). If the M-number is really the PO, work orders need a PO field and WO-1539's data should be corrected.
