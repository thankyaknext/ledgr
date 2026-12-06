# ShopLedger: project context for Claude

Read this first. A dated decision log is in `docs/HISTORY.md`. Product and setup docs: `README.md`, `DESIGN.md`, `ASSUMPTIONS.md`, `docs/ADMIN_GUIDE.md`, `docs/DEPLOY.md`.

## What this is
A multi-tenant shop-floor web app (Next.js 15 App Router + TypeScript strict, Tailwind v4, Supabase Postgres/Auth/RLS/Storage, Zod, Vitest, Playwright). The first real tenant is **CSR Machine Inc.**, a machine shop in Alberta. Mobile-first, used on the floor by operators.

## Branches and modes (important)
| Branch | Purpose | `DEFAULT_MODE` in `lib/features.ts` |
|---|---|---|
| `claude/nifty-dijkstra-7bjble` | **Live trial**. GitHub default branch; Vercel deploys it. | `"checklist"`: only Turning → Lathes (board + daily checklist), Account, and Admin for admins. Everything else greyed out, and its addresses redirect to `/turning/checklist`. |
| `experimental` | **Full app**; new features go here | `"full"` |

- New features go to `experimental`. Fixes to the trial go to the live branch. To move a feature to the trial, merge it, but keep the live branch's `DEFAULT_MODE` line.
- `NEXT_PUBLIC_SHOPLEDGER_MODE` (`full` | `checklist`) overrides the default at build time.
- On the live branch, run the full e2e suite against a full-mode build: `NEXT_PUBLIC_SHOPLEDGER_MODE=full npm run build`. The trial tests run with a checklist build and `E2E_MODE=checklist`.
- Version tag `v0.2-full` = commit `51a9c04` (the full app before trial mode). Pushing tags from the cloud session is blocked by its proxy; the user can push tags from their PC.

## Shop data (real; keep in sync: `scripts/staff.ts`, `scripts/seed.ts`, `scripts/setup-shop.ts`)
- **Org:** CSR Machine Inc. Timezone `America/Edmonton` (tzdata 2026e: UTC-6 year-round). **Imperial only.** Weeks start Monday.
- **Sites (north-up squares; `radius_m` = half the side):**
  - Lathe Bay 51.65106600144373, -113.87798299312846: **70 × 70 m**
  - Milling Bay 51.65052607696651, -113.87791535517614: **35 × 35 m**
- **Saws:** Saw 1 and Saw 2, both Hyd-Mech SA23 (department key `saw`; formerly "Cutter").
- **Lathes:** L1/L2/L8/L9/L17 Captain L370 · L3 Cadet · L4/L5 LB4000 EX · L6/L7/L10/L11 Captain L470 · L12/L21 Cadet L1420 · L13 Cadet Twin Turret · L14/L20 Crown · L15 LB35 Longbed · L16 LB35 Shortbed · L18 Crown L1060 · L19 Cadet Longbed (**retired**) · Manual Lathe.
  - **Open question:** the user's "SHOP OUTLAY" spreadsheet says L20 = LB4000 and L21 = Cadet (manual bay), plus a Manual Mill. Not resolved; the handwritten list is used.
- **Mills:** unknown; none added for real.
- **Work order:** WO-1539, Tryton Tool Services, 100 pcs, part **Top Sub**, part number **M016328-01**, operations **OP1, OP2**.
- **Staff** (`@csrmachine.test` placeholder sign-ins; temporary password **`fenix123`** for all):
  - Robert Katana: CEO, owner
  - Jeffrey Penalba: Day Supervisor, supervisor (saw, turning, milling, maintenance)
  - Justin Brunner: Machinist, operator
  - Operators: Zareef Rezai, Ibrahim Gumati, Wilbert Banugon, Udaypal Singh, Tyler Hann, Vinzent (no last name given), Abobacker Shebani. All operators: saw, turning, milling.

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

## The user and how to work with them
- Shop owner side, not a developer. Works in **Windows PowerShell** on two PCs (`C:\Users\Addir\ledgr`, `C:\Users\Rob\ledgr`). Give **step-by-step PowerShell commands, each in its own code block**, and explain what each step does. They often send phone photos of the screen; read errors from them.
- Common local fixes:
  - `git checkout -- lib/database.types.ts package-lock.json` before pulling
  - `npm install-scripts approve esbuild` / `approve supabase`, then `npm install`
  - `.env.local` must be created per PC (the PowerShell block is in README / earlier instructions)
- `npm run db:fresh` / `db:seed` / `db:reset` are **local only**. Never run them against hosted.
- They like: confirming assumptions in a short list, being told what they need to decide, and honest caveats.
- Not done yet / offered:
  - hosting (guide in `docs/DEPLOY.md`; not yet deployed as of 2026-12-06)
  - forced password change at first sign-in
  - custom SMTP
  - a second Supabase project for Vercel previews
  - whether Admin should also be disabled in the trial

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
