# Assumptions and decisions

Decisions made without blocking on questions. Each is easy to revisit.

## Confirmed with the shop owner
- **Units:** imperial only in v1. Every dimension record stores `unit` (`in` today), so enabling metric later is a UI change.
- **Timezone:** Alberta, stored as the IANA zone `America/Edmonton` (Settings). Totals follow whatever offset the tz database gives. Release 2026e has Alberta on UTC-6 year-round from March 2026, and using the IANA zone means future changes are picked up automatically. Weeks start Monday.
- **Accent:** indigo. **Supabase:** built and tested against a local stack; deploy steps for a hosted project are in the README.

## Time clock
- "You are about 340 m from Main Shop" reports the distance to the **edge** of the nearest site's circle, which is the distance the worker actually needs to move.
- Strict mode is the default. Lenient mode is available in Settings.
- Accuracy over the threshold is **rejected** (not just flagged), because a 300 m reading can't prove presence.
- Anomaly thresholds:
  - the same 7-decimal coordinates in 3 or more punches (organization-wide, 30 days)
  - accuracy ≤ 1 m
  - accuracy < 10 m with no altitude
  - more than 250 km/h and more than 5 km between punches
  - a device not seen before for that user (the first device registers silently)
  - entries open longer than 16 h
- Device identity is a random ID in browser storage, hashed with a server salt. Clearing site data looks like a new device, which is intended.
- Corrections: supervisors and admins correct entries directly, with a required reason (supervisors can't correct their own time). Operators file correction or missed-punch requests, which a supervisor or admin approves. This covers "admins approve time corrections" without blocking supervisors.
- Forgotten clock-outs are flagged when the clock, Who's in or Review pages load. Schedule `flag_stale_time_entries()` with `pg_cron` for strict timing.
- Entries count toward the day they started (clock-in day) in timesheets.

## Production
- **Pieces per insert edge** = turning `production_logs` on the tool's machine between this change and the next change of the same tool. A manual override always wins. If two jobs share a machine, all their pieces count, which matches how an edge actually wears.
- "Average pieces per insert" = pieces on completed edges ÷ number of new inserts. "Expected life" is per edge. Amber at 80%, red at 100%.
- **Inspection plans are keyed by part number**, so they carry over to every work order for that part. Measurements snapshot the nominal and limits at inspection time.
- **Warn (amber)** = inside tolerance but within 10% of the band width of either limit (configurable). Exactly at a limit is in tolerance, amber.
- Tight-tolerance reminder: pieces logged since the last inspection record for the part, compared with the smallest `check_every_n` among its tight characteristics.
- **First-run approval** is per setup. Logging production against a setup without an approved first run shows a warning but is not blocked, as specified.
- **Setups** are versioned per part number and operation. "Reuse" clones the newest setup (finalized first) into a new draft. Finalized setups are immutable (enforced by a trigger). Photos can only be added while a setup is a draft.
- **"Shim"** means tool-height and workholding shims (tool height, center height, holder, fixture, chuck jaws). The model is isolated in `shim_logs` with `items` as a JSON stack, so a different meaning only changes that table and the form.
- A part belongs to one work order (`parts.work_order_id`). The same part number on a new work order is a new part row. "Last used" and plan lookups go by part number.
- Running totals: "cut" = Saw department pieces; "machined" = every other production department.
- **Operations:** each part lists its operations in order (e.g. `OP1, OP2`). Machining logs record which operation they are for, and each operation has its own counter. A part counts as finished when its last operation reaches the quantity. Parts without operations fall back to one "Machined" counter.

## Maintenance (requirements not fully specified)
- v1 is a maintenance log per machine (date, type, description, technician = the logged-in user, downtime minutes, optional photo) plus per-machine history and a downtime total.
- Deferred: preventive schedules, work requests, spare-parts inventory, meter-based service. The module has its own folder, table and registry entry to receive them.
- Maintenance can log against any machine, not only "maintenance" machines.

## Auth and accounts
- Public sign-up is disabled in Supabase. People join by invitation (email) or are created by an admin with a temporary password.
- First-run `/setup` is available only while the database has no organizations.
- Sign-in lockout: 8 failures for the same email in 15 minutes pauses sign-in for that email (stored as a SHA-256 hash, never the address). This is on top of Supabase's per-IP limits. Messages never reveal whether an account exists.
- Admins and owners implicitly belong to every department. Operators and supervisors work only in their assigned departments.

## Platform
- Next.js 15 (latest stable line at build time) with Tailwind v4. Tokens are CSS-first (`@theme`) rather than a `tailwind.config.js`.
- `cut_details` and other 1:1 children are joined through composite keys, so PostgREST returns arrays. The query layer normalizes them.
- PWA-lite: web manifest and icons, installable. No service worker or offline cache in v1.

## CSR Machine Inc. (customer data)
- "Cutter" was renamed **Saw** throughout (department key `saw`, route `/saw`). Migration `20261203000900` moves existing data. Internal names such as `cut_details` and "pieces cut" are unchanged, because a saw cuts.
- **Site sizes (confirmed):** Lathe Bay is a 70 × 70 m square and Milling Bay a 35 × 35 m square, both north-up. In the data, `radius_m` holds half the side (35 m and 17.5 m). Admins can switch a site to a circle in the site editor. Rotated rectangles aren't supported yet.
- Titles map to roles: CEO → Owner, Day Supervisor → Supervisor, Machinist → Operator. The title itself is stored as a job title on the membership.
- Staff emails use the placeholder domain `csrmachine.test`. Replace them with real addresses in Admin → Users before going live (or invite people by email).
- **Top Sub part number (confirmed):** `M016328-01`.
- Departments: Justin (Machinist) works Saw, Turning and Milling; Jeffrey (Day Supervisor) has all four.

## Daily machine checklist
- Applies to **turning** machines (from the shop's lathe sheet). The checks are the sheet's columns. Each answer is OK, topped up/fixed, or problem; a problem needs a note.
- "Necessary" is enforced in the database: pieces can't be logged on a lathe until that day's checklist (the shop's local date) is signed. A reported problem **blocks the lathe** (confirmed): no pieces can be logged on it until a supervisor (or admin/owner) clears it with a note saying what was done. The clearance is the only change ever allowed to a signed checklist and is recorded in the audit trail.
- Sign-off = the logged-in operator ticks a confirmation and signs, which records their name and the server time. One checklist per lathe per day; signed checklists can't be edited or deleted.
- Seeded lathes: Lathe 1 and Lathe 2. The paper sheet has rows for up to 20 lathes; add the rest under Admin → Machines (department Turning) and they appear automatically.

## Lathes and machine status
- The turning department is L1–L21 plus a Manual Lathe (L1/L2/L8/L9/L17 Captain L370; L6/L7/L10/L11 Captain L470; L4/L5 LB4000 EX; L12/L21 Cadet L1420; L3 Cadet; L13 Cadet Twin Turret; L14/L20 Crown; L18 Crown L1060; L15 LB35 Longbed; L16 LB35 Shortbed). **L19 (Cadet Longbed) is retired.** The Manual Lathe is on the board and needs the daily checklist like the CNC lathes. The saw department is Saw 1 and Saw 2, both Hyd-Mech SA23. The demo setups, tools and history use L1 and L2.
- Machine status is **Available**, **Crashed** or **Down for maintenance** (plus Retired, admin only). Anyone in the machine's department can take it out of service with a note; returning it to Available needs a supervisor. Out-of-service machines can't have pieces logged in any department.
- The dashboard's "X of Y" daily-check count only includes available lathes.

## LDGR look and feel (UI overhaul, 2026-12-15)
- The app is now called **LDGR** on screen (sign-in, sidebar, email subjects). The npm package name, the `sl.*` storage keys and the `--sl-*` CSS variables keep their old names so nothing breaks; old migrations are unchanged.
- Visual and interaction change only: no migrations, no changes to server actions, RLS, RPCs, validation or business rules. All existing tests pass unchanged.
- Checklist-only "trial mode" no longer exists (removed 2026-12-06), so the redesign targets the full app only.
- Boards have **no drag and drop**. Status changes keep using the existing dropdowns and forms (gloves, touch screens, and the supervisor-only rules stay obvious).
- Rows are 48 px tall by default for gloved hands; the 36 px compact density only applies with a mouse on a wide screen.
- Status chips are a little stronger than a typical pastel and have a same-hue border, so they read under bright shop lighting.
- The work-order **board stage** (Saw / OP1 / OP2 / Done) is worked out from the existing counters: the first stage that hasn't reached the required quantity. Nothing new is stored.
- Time review's **Board** view also shows entries reviewed or corrected in the last 14 days (read-only, same table, supervisors only).
- The Today strip shows how many people are clocked in only to supervisors and up (the database only lets them see others' entries); operators see their own status.
- Inspection records are grouped by part number (there's no separate "characteristic" record to group by in the list).
- The Typewriter heading font is optional and per device; the default is Standard.
- Gallery cards use icon tiles, not cover images: the app has no machine photos.

## Traveler (QR tracking), Phase 1 (2026-12-16)
- Off by default per company (`org_settings.traveler_enabled`). Until it is on, scans are refused and nothing else changes.
- One traveler per work order, created automatically (and for existing work orders). The QR link is `/t/<8-character id>?k=<token>`. The token is a keyed hash of the id and a version number, so nothing secret is stored; "Replace QR" bumps the version and old printouts show "replaced". The token is never a login: you still have to be signed in to that company.
- Route: Material received → Released to saw → Cutting finished → Ready at workstation → (Received at milling) → Received for shipping → Shipped. Turning is not a scan step; the OP1/OP2 counters stay the source for machining.
- **Pre-cut** work orders (`requires_saw = false`) skip both saw steps; "Material received" then counts pieces. Raw material is free text ("12 bars × 12 ft") and isn't compared with piece counts.
- "Received at milling" only appears when the work order is marked as going to milling (`requires_milling`, default off).
- **Flow model:** a piece step can't pass the step before it; the next step opens once the previous one has pieces. Partial shipments are allowed. A step is done when it reaches the order quantity, or when a supervisor closes it short with a reason.
- "Cutting finished" takes its piece count from Saw logs for that work order (entered once). It can't be confirmed until the Saw has logged the order quantity, unless a supervisor closes it short.
- New department **Shipping & receiving** (no menu page of its own): tick it for people who receive material and ship. Supervisors and up can confirm any step. Ready at workstation: Saw, Turning or Milling people.
- Only supervisors and up can override (skip order/limits), close short, or reverse, and each needs a written reason. Nothing is ever edited or deleted: corrections are new events.
- Scan time and person are always set by the server. Each scan carries a one-time id from the phone, so a retry saves it once. No location is recorded for scans.
- Optional settings (all off by default): require clock-in to scan, require heat/lot on receiving, require carrier and tracking on shipping. Stuck threshold 24 h and QR size 1.5 in are stored for later phases.

## Traveler, Phase 2 (2026-12-16)
- The traveler page shows only the step(s) the signed-in person can confirm right now, with one big Confirm button. Otherwise it says what's next and who does it.
- When a step is closed short, the steps after it only need that many pieces (database update `20261217001700_traveler_target.sql`).
- Saw logs made before the traveler reached the saw don't open the later steps. Cut pieces only count once "Released to saw" is confirmed.
- Existing work orders already in production start the traveler at "Material received". A supervisor can use **Override** (with a reason) to catch one up.
- An old or wrong QR key still shows the job (read-only), so people can see where it is, but nothing can be confirmed from it.
- Opening a traveler from inside the app (the work order's **Traveler** button) needs no key. Those confirmations are marked "manual" and QR scans are marked "scanned".
- Completed or cancelled work orders show the traveler read-only.
- "Shipping & receiving" doesn't appear in the Departments on/off list or as a machine department: it's only a group you tick for people.

## Traveler, Phase 3: QR and printing (2026-12-16)
- Only supervisors and up can open the print page, because it shows the secret part of the link. Operators scan; they don't print.
- QR codes are made on the server (`qrcode` package) as black-on-white SVG with error correction Q (about 25% of the code can be dirty or torn). A decoder test confirms the printed code reads back as the exact link.
- The link always uses the live address (`NEXT_PUBLIC_SITE_URL`), not the address of the PC that printed it, so codes printed from a preview or a local PC still point to the real app.
- The printed sheet is black and white on purpose, whatever the screen theme.

## Uploaded customer drawings (2026-12-21)
- The M-number on CSR's sheets (e.g. M016328-01) is the customer's **PO (part order) number**, now stored in `work_orders.po_number`. WO-1539's `part_number` still holds M016328-01 until the real drawing part number is known.
- Only supervisors and up upload and print sheets (the printed QR is a key). Operators scan.
- The header is added on every print, never saved, so it always shows the current QR, quantity, PO # and heat #.
- Heat # = the latest heat/lot from traveler receiving; if none, from Saw logs. Several different values are joined with " / ".
- Material Grade = the parts' material; Material Size = the parts' new **Material size** field. Blank values print as an empty line to fill in by hand.
- The blank-margin check runs in the browser. If it can't read a PDF it says so, and the supervisor checks the printout.
- PDFs only, up to 25 MB. Password-protected PDFs are refused with a message.
- QR stickers: 6 per letter page, each with the work order number, part, quantity and 8-character id, so someone without a phone can still type the id.
- Reprinting doesn't change the code; only **Replace QR** does.
- Future (not built): uploaded work-order sheets with the QR stamped on automatically. See `docs/traveler/PLAN.md` §9.

## New work order from a drawing (2026-12-21)
- Free text-only reading, by the user's choice. No AI, no OCR, nothing leaves the browser except the drawing being saved.
- When a value is unclear it's left blank with a note: several PO lines (unless one matches the drawing's part number), dates like 03/04/2026, or labels with no believable value next to them.
- Customer, PO #, quantity and due date come from the PO first; part details from the drawing first. Typed values are never overwritten.
- The work order number is suggested as the highest WO-number plus one. It can be changed.
- The PO is read but not saved, because POs usually show prices and everyone in the company can open work order files.
