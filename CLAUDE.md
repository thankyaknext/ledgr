# LDGR (formerly ShopLedger): project context for Claude

Read this first. A dated decision log is in `docs/HISTORY.md`. Product and setup docs: `README.md`, `DESIGN.md`, `ASSUMPTIONS.md`, `docs/ADMIN_GUIDE.md`, `docs/DEPLOY.md`.

## What this is
A multi-tenant shop-floor web app (Next.js 15 App Router + TypeScript strict, Tailwind v4, Supabase Postgres/Auth/RLS/Storage, Zod, Vitest, Playwright). The first real tenant is **CSR Machine Inc.**, a machine shop in Alberta. Mobile-first, used on the floor by operators.

## Branches (important)
**One branch only:** `claude/nifty-dijkstra-7bjble` (GitHub default; Vercel deploys it). **Full app, everything enabled.**

- On 2026-12-15 the user asked to keep just one branch. `experimental` (identical code) was retired; the cloud session's proxy can't delete remote branches, so the user deletes it on GitHub. Don't recreate it or any other branch unless asked.

- A checklist-only "trial mode" was added on 2026-12-04 and **reverted on 2026-12-06 at the user's request**. The user saw the Lathes checklist disappear. Both branches are back to the full app as of commit `51a9c04`. Don't reintroduce a feature switch unless asked.
- Version tag `v0.2-full` = commit `51a9c04`. Pushing tags from the cloud session is blocked by its proxy; the user can push tags from their PC.

## Shop data (real; keep in sync: `scripts/staff.ts`, `scripts/seed.ts`, `scripts/setup-shop.ts`)
- **Org:** CSR Machine Inc. Timezone `America/Edmonton` (tzdata 2026e: UTC-6 year-round). **Imperial only.** Weeks start Monday.
- **Sites (north-up squares; `radius_m` = half the side):**
  - Lathe Bay 51.65106600144373, -113.87798299312846: **70 × 70 m**
  - Milling Bay 51.65052607696651, -113.87791535517614: **35 × 35 m**
- **Saws:** Saw 1 and Saw 2, both Hyd-Mech SA23 (department key `saw`; formerly "Cutter").
- **Lathes:** L1/L2/L8/L9/L17 Captain L370 · L3 Cadet · L4/L5 LB4000 EX · L6/L7/L10/L11 Captain L470 · L12/L21 Cadet L1420 · L13 Cadet Twin Turret · L14/L20 Crown · L15 LB35 Longbed · L16 LB35 Shortbed · L18 Crown L1060 · L19 Cadet Longbed (**retired**) · Manual Lathe.
  - **Open question:** the user's "SHOP OUTLAY" spreadsheet says L20 = LB4000 and L21 = Cadet (manual bay), plus a Manual Mill. Not resolved; the handwritten list is used.
- **Mills:** unknown; none added for real.
- **Work order:** WO-1539, Tryton Tool Services, 100 pcs, part **Top Sub**, **PO # M016328-01** (the M-number is the PO, not the drawing part number; `part_number` still holds it until the real one is known), operations **OP1, OP2**.
- **Staff** (`@csrmachine.test` placeholder sign-ins; temporary password **`fenix123`** for all):
  - Robert Katana: CEO, owner
  - Jeffrey Penalba: Day Supervisor, supervisor (saw, turning, milling, maintenance)
  - Justin Brunner: Machinist, operator
  - Operators: Zareef Rezai, Ibrahim Gumati, Wilbert Banugon, Udaypal Singh, Tyler Hann, Vinzent (no last name given), Abobacker Shebani. All operators: saw, turning, milling.

## Hosting (in progress as of 2026-12-10; confirm with the user before assuming it's live)
- **Supabase project:** name `ldgr`, ref **`qdmteahpfolmmeqcuqax`**, URL `https://qdmteahpfolmmeqcuqax.supabase.co` (free plan). Data API is on.
  - All migrations were pushed from the user's PC with `npx supabase link --project-ref qdmteahpfolmmeqcuqax`, then **`npx supabase db push --linked`**.
  - CLI v3 targets the *local* stack unless `--linked` is given; the user's first push went to local by mistake.
- **Domain:** **`ldgr.ca`** at Porkbun. App address **`https://app.ldgr.ca`**, via a CNAME `app` → the target Vercel shows.
  - Leave Porkbun's existing `ldgr.ca` ALIAS and `*` CNAME (parking, `pixie.porkbun.com`) alone.
- **Vercel:** imports `thankyaknext/ledgr` (default branch `claude/nifty-dijkstra-7bjble`). Env vars:
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (marked sensitive), `NEXT_PUBLIC_SITE_URL=https://app.ldgr.ca`, `DEVICE_HASH_SALT`
  - Environments: Production and Preview, so **previews share the live database**.
  - Last known step: adding the DNS record (step 4 of `docs/DEPLOY.md`).
- **Supabase Auth:** sign-up off; Site URL / redirect `https://app.ldgr.ca` (`/**`).
  - **Email templates can't be edited** without custom SMTP, so they're skipped.
  - Built-in email delivers only to a few addresses, so staff use the temporary password, not invites or resets.
  - **Forgotten passwords:** Admin → Users → Edit → **Set temporary password** (added 2026-12-13). Admins/owner only; only the owner can reset an owner; never yourself (use Account). Logged in `audit_log` (never the password).
- **Remaining first-run steps:**
  1. `/setup` with Robert's real email (owner).
  2. `npm run setup:shop -- .env.hosted` on the user's PC.
  3. **Trust this connection** from the shop Wi-Fi.
  4. Add to Home Screen on phones.
- **After it's live:**
  - Code pushed to the default branch auto-deploys.
  - **Any new migration needs the user to run `npx supabase db push --linked`.** Say so explicitly whenever a change includes one.
  - Keep migrations non-destructive (no backups on the free plan).
  - Never run `db:fresh` / `db:seed` / `db:reset` against hosted.

## Key product rules (enforced in Postgres, not just the UI)
- RLS on every table via `app.*` SECURITY DEFINER helpers that read `memberships` live. Composite FKs `(organization_id, id)` everywhere. `supabase/tests/rls_isolation.sql` auto-discovers every table with `organization_id`; it must stay green.
- **Clock:** `public.clock_punch` is service-role only. The server decides inside/outside: circle or square sites, strict mode (`reach + accuracy ≤ radius`) by default. Anomaly flags go to the review queue.
  - **Trusted shop network:** weak-GPS punches are accepted from a trusted IP (IPv4 /32, IPv6 /64) if the reading could be the site. Shop desktops have no GPS.
- **Daily lathe checklist** (7 checks from the shop's paper sheet, in `features/turning/checklist.ts`): signed by the operator, immutable, one per lathe per local day.
  - Pieces can't be logged on a turning machine without today's checklist.
  - A **Problem** answer blocks the lathe until a **supervisor clears it** with a note.
- **Machine status:** Available / Crashed / Down for maintenance. Anyone in the department can take a machine out of service (note required). **Only a supervisor can set it back to Available.** Out-of-service machines can't log pieces.
- **Operations:** parts list operations (OP1, OP2…); machining logs record the operation; per-op counters on the work order and part pages.
- Audit trail on edits; soft deletes; edits need a reason; idempotency keys on inserts.
- Design: teal accent (`#0f766e` light, `#2dd4bf` dark), warm grays, Light/Dark/System widget (`lib/theme.ts`). All colours are tokens in `app/globals.css`. Both themes are WCAG AA, checked with axe.
- **LDGR workspace look (2026-12-15):** shown name is LDGR. Pages use `PageHeader` (icon tile + title + accent bar), `ViewTabs`, `DataTable`/`RowGroup` (phone card stack), `BoardView`, `GalleryView`, `CalcFooter`, chips from `lib/chips.ts`, and the `TodayStrip`. Rules for new views are in `DESIGN.md`. Turning's first tab is **Lathes** (`/turning/checklist`); the Turning menu item opens it. Account has a per-device Standard/Typewriter heading font (`sl.type`).
- **Traveler (QR tracking), in progress** (plan and phases: `docs/traveler/PLAN.md`). Phases 1–3 done 2026-12-16 (database, rules, tests; scan page `/t/<id>`; QR generator and print page `/t/<id>/print` with sheet + stickers; on/off switch and QR size in Admin → Settings; Pre-cut / Goes to milling on the work order form). Phase 4 (work-order traveler list/board, exceptions review, stuck threshold) next. **Uploaded customer drawings** done 2026-12-21 (PLAN §9): work order page → upload PDF → **Print with QR** stamps QTY/WO#/PO#, material grade/size, heat # and the QR on page 1 (`features/traveler/stamp.ts`). The M-number (M016328-01) is the **PO #** (`work_orders.po_number`). **New from drawing** (`/orders/from-drawing`, 2026-12-21): reads PDF text in the browser to prefill a work order (`features/work-orders/drawing-text.ts`); user chose free text-only over AI, so no AI/OCR unless asked. Phase 5 (station QR) only if asked. Off by default (`org_settings.traveler_enabled`). Route rules live in `features/traveler/route.ts` **and** `app.traveler_state` / `public.traveler_scan`: change both together (`tests/db/traveler.test.ts` compares them). `traveler_events` is append-only. Pre-cut work orders (`requires_saw = false`) skip the saw steps. Department `shipping` = Shipping & receiving (no menu module).

## The user and how to work with them
- Shop owner side, not a developer. Works in **Windows PowerShell** on two PCs (`C:\Users\Addir\ledgr`, `C:\Users\Rob\ledgr`). Give **step-by-step PowerShell commands, each in its own code block**, and explain what each step does. They often send phone photos of the screen; read errors from them.
- Common local fixes:
  - `git checkout -- lib/database.types.ts package-lock.json` before pulling
  - `npm install-scripts approve esbuild` / `approve supabase`, then `npm install`
  - `.env.local` must be created per PC (the PowerShell block is in README / earlier instructions)
- `npm run db:fresh` / `db:seed` / `db:reset` are **local only**. Never run them against hosted.
- They like: confirming assumptions in a short list, being told what they need to decide, and honest caveats.
- They ask for a full conversation export from time to time. The session transcript is `~/.claude/projects/-home-user-ledgr/<session>.jsonl`. Convert it to Markdown (user and assistant text plus one line per action; drop tool output and `<system-reminder>` blocks), check it for personal details, and send it with SendUserFile. Never commit it to the repo.
- Not done yet / offered:
  - finishing the hosting (see Hosting above)
  - forced password change at first sign-in
  - custom SMTP
  - a second Supabase project for Vercel previews

## Working in the cloud session (for Claude)
- Docker isn't running after a container restart: `dockerd > /tmp/dockerd.log 2>&1 &`, then
  `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start -x realtime,imgproxy,studio,edge-runtime,logflare,vector,supavisor,postgres-meta`.
- Kill the old server before re-testing: `pkill -f next-server`.
- Checks before pushing:
  - `npm run lint`
  - `npx tsc --noEmit` (ignore `.next/` noise)
  - `npm test` (unit + RLS)
  - `npm run build`
  - `npm run start`, then `npx playwright test`. Playwright uses `/opt/pw-browsers/chromium` automatically.
- New migrations go in `supabase/migrations` with a later timestamp; then `npm run db:types`. Enum `ADD VALUE` needs its own migration file.
