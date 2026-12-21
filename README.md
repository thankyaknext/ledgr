# ShopLedger

Shop administration for machining companies: location-verified time clock, and fast shop-floor logging for the Saw, Turning, Milling and Maintenance departments. Built multi-tenant from day one: every row belongs to an organization, and Postgres Row Level Security keeps organizations fully isolated.

The product name lives in one constant: `lib/config.ts → APP_NAME`.

- **Stack:** Next.js 15 (App Router, TypeScript strict) · Tailwind CSS v4 with Radix primitives (shadcn-style components, restyled) · Supabase (Postgres, Auth, RLS, Storage) via `@supabase/ssr` · Zod · React Hook Form · TanStack Query (pickers only) · Leaflet + OpenStreetMap · Recharts · Vitest · Playwright.
- **Docs:** [DESIGN.md](DESIGN.md) (tokens), [ASSUMPTIONS.md](ASSUMPTIONS.md) (decisions), [docs/ADMIN_GUIDE.md](docs/ADMIN_GUIDE.md) (for shop admins).

---

## Local setup

Requirements: Node 20+ (22 recommended), Docker (for local Supabase), `psql` (for the RLS test suite).

```bash
npm install
```

```bash
npx supabase start
```

The first start downloads images. If an image registry rate-limits you, run `SUPABASE_INTERNAL_IMAGE_REGISTRY=docker.io npx supabase start`. Services the app does not need can be skipped with `-x realtime,studio,edge-runtime,logflare,vector,supavisor,imgproxy`.

```bash
cp .env.example .env.local
```

Fill `.env.local` from the output of `npx supabase status -o env` (`API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY`). Set `DEVICE_HASH_SALT` to any long random string (`openssl rand -hex 24`).

```bash
npm run db:fresh
```

That resets the database (applies every migration in `supabase/migrations`) and seeds demo data. Run `npm run db:types` only after changing the schema yourself.

```bash
npm run dev
```

Open http://localhost:3000. Seeded accounts for **CSR Machine Inc.** (temporary password `fenix123`; everyone should change it under Account):

| Title | Role | Email | Departments |
|---|---|---|---|
| CEO | Owner | `robert.katana@csrmachine.test` | all |
| Day Supervisor | Supervisor | `jeffrey.penalba@csrmachine.test` | Saw, Turning, Milling, Maintenance |
| Machinist | Operator | `justin.brunner@csrmachine.test` | Saw, Turning, Milling |
| Operator | Operator | `zareef.rezai@`, `ibrahim.gumati@`, `wilbert.banugon@`, `udaypal.singh@`, `tyler.hann@`, `vinzent@`, `abobacker.shebani@csrmachine.test` | Saw, Turning, Milling |

Seeded work: **WO-1539**, Tryton Tool Services, 100 × *Top Sub* (part number `M016328-01`, 4145H MOD), with operations OP1 and OP2. All 100 blanks are cut, and recent OP1/OP2 production is logged by Justin and Jeffrey. The sites are the **Lathe Bay** (square, 70 × 70 m) and the **Milling Bay** (square, 35 × 35 m).

To clock in from somewhere other than the shop, either temporarily move a site under **Admin → Sites & geofence → Use my current location**, or use browser devtools → Sensors to override your location. Emails sent locally (password reset, invites) appear in Mailpit at http://127.0.0.1:54324.

**First-run setup (empty database):** with no organizations, `/` redirects to `/setup`, which creates the first organization and its owner. Run `npm run db:reset` without seeding to try it.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint`, `npm run typecheck` | ESLint, `tsc --noEmit` |
| `npm test` | Vitest: unit tests (geofence, tolerance, units, time, CSV, schemas) **and** the RLS suite when a local DB is reachable |
| `npm run test:rls` | Tenant-isolation SQL suite (`supabase/tests/rls_isolation.sql`) via `psql` |
| `npm run test:e2e` | Playwright flows (login, reset password, clock in/out inside and outside the fence, log a saw cut, OP1 pieces, out-of-tolerance inspection, setup reuse). Needs `npm run build` first; it starts `npm run start` and reseeds the DB |
| `npm run db:reset` | Drop and re-apply all migrations (local) |
| `npm run db:types` | Regenerate `lib/database.types.ts` from the local schema |
| `npm run db:seed` | (Re)create the demo organization. Safe to re-run; works against hosted Supabase too |
| `npm run db:fresh` | reset + seed |

### Environment variables

| Name | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon / publishable key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | used only in `lib/supabase/admin.ts` (marked `server-only`): clock punches, invites, first-run setup, login lockout counters |
| `NEXT_PUBLIC_SITE_URL` | server | base URL in invite and reset emails |
| `DEVICE_HASH_SALT` | server | salt for hashing device identifiers |
| `SUPABASE_DB_URL` | tests | direct Postgres URL for `npm run test:rls` |

---

## Deploying

1. **Create a Supabase project.** Then:
   ```bash
   npx supabase link --project-ref <ref>
   ```
   ```bash
   npx supabase db push --linked
   ```
   This applies the migrations, including RLS, functions and the private `shop-photos` storage bucket.
2. **Auth settings** (Supabase dashboard → Authentication):
   - Disable **Allow new users to sign up**. Users only join by invitation.
   - Set **Site URL** to your production URL, and add `https://<your-domain>/**` to **Redirect URLs**.
   - **Email templates:** once custom SMTP is set up (Supabase locks template editing without it), paste `supabase/templates/recovery.html` into *Reset password* and `supabase/templates/invite.html` into *Invite user*. They link to `/auth/confirm?token_hash=…`, so links work on any device. Until then the default emails work for password resets opened in the same browser.
   - Configure custom SMTP for production email volume.
   - Leave the built-in rate limits on. The app also locks an account for 15 minutes after 8 failed sign-ins.
3. **Vercel:** import the repository and set the environment variables above (never prefix the service-role key with `NEXT_PUBLIC_`). Deploy.
4. **First run:** visit the site, which redirects to `/setup` and creates your organization and owner account. Then add your site (geofence) and invite people.
5. **Optional:** to flag forgotten clock-outs without waiting for someone to open the review page, schedule `select public.flag_stale_time_entries();` hourly with `pg_cron`.

Seeding a hosted project with demo data is possible (`npm run db:seed` with the hosted URL and service key in `.env.local`), but don't do it in production.

---

## Architecture

```
app/
  (auth)/            login (/), forgot-password, reset-password, setup, no-access
  (app)/             protected app shell: dashboard, clock, timesheet, orders, parts,
                     saw, turning/*, milling, maintenance, team, review, admin/*, account
  (kiosk)/kiosk      full-screen rotating entrance code
  api/export/*       CSV exports
  auth/confirm       email link handler
components/ui        design-system primitives (Button, Field, Dialog, Table…)
components/shell     sidebar, top bar, mobile tab bar, slide-over menu
features/<feature>/  server actions, queries, schemas and components per feature
  registry.ts        department module registry
lib/                 supabase clients, auth/session, geo, tolerance, units, time, csv
supabase/migrations  schema, RLS, functions (source of truth)
supabase/tests       SQL tenant-isolation suite
tests/unit, tests/db, tests/e2e
```

### Multi-tenancy and security

- Every business table has `organization_id`. Child rows reference parents with **composite foreign keys** `(organization_id, id)`, so a row can never point at another tenant's data, even through a crafted insert.
- RLS policies call `SECURITY DEFINER STABLE` helpers in the private `app` schema (`app.is_member`, `app.has_min_role`, `app.in_department`, `app.can_edit_log`). They read `memberships` on every query, so **deactivating a user takes effect immediately**. Nothing is cached in JWT claims.
- Roles: operator < supervisor < admin < owner.
  - Operators edit their own logs.
  - Supervisors edit logs in their departments, review time, approve first runs and manage work orders.
  - Admins manage users, sites, machines, tools and settings.
  - Owners also rename the organization and grant the owner role. A trigger keeps at least one owner.
- The UI hides what you can't do, but every rule is enforced in Postgres.
- **Audit trail:** `app.audit_row()` triggers record every UPDATE/DELETE on logs, time entries, setups, inspections, sites, memberships and work orders (who, when, old row, new row, changed fields, reason). Logs are soft-deleted. Edits made through the app require a reason.
- **Server-decided facts:** `production_logs.user_id` and `logged_at` are forced by a trigger, `time_entries` can only be written by the clock RPC, and inspection pass/fail is computed in the database.
- **Idempotency:** inserts carry a client-generated `idempotency_key` (unique per organization), so retries and double taps are safe. This is the hook for a future offline retry queue.

### RLS tests

`supabase/tests/rls_isolation.sql` creates organizations A and B with a row in **every** table, then signs in as an admin of A. It automatically discovers every table and view with `organization_id` and asserts:
- SELECT sees nothing of B
- UPDATE and DELETE touch nothing of B
- inserting a B row fails
- an A row can't be moved into B

It also checks RPCs, storage paths, role escalation, server-forced timestamps, secret access, and that revocation takes effect immediately. A deliberately broken policy makes it fail. It runs as part of `npm test`.

---

## Location-verified clock: what it can and cannot prevent

How it works:
1. The phone takes one fresh, high-accuracy reading (`maximumAge: 0`) only when the worker taps Clock in or Clock out. There is no background tracking.
2. The browser sends the raw reading to a server action. The server authenticates the user and calls `public.clock_punch`, which is executable **only by the service role**, so the user agent, IP and device hash can't be forged by calling the API directly.
3. The database measures the reading against every active site and picks the one it is deepest inside (or closest to). Sites are circles (radius) or north-up squares (half-width from the centre to each side). It applies the accuracy rule and uses `now()` for the time.
   - **Accuracy:** readings worse than `max_accuracy_m` (default 100 m, overridable per site) are rejected.
   - **Strict mode** (default): `reach + accuracy ≤ radius`, so the whole uncertainty circle must be inside. For a circle, reach is the distance to the centre; for a square, it is the larger of the north and east offsets.
   - **Lenient mode:** `reach ≤ radius`.
4. Evidence is stored on the entry: coordinates, accuracy, altitude, heading, distance, matched site, user agent, salted device hash and IP.
5. Anomalies are **flagged for supervisor review, never silently blocked**:
   - the same coordinates in 3 or more punches
   - accuracy of 1 m or better
   - GPS-grade accuracy with no altitude
   - more than 250 km/h of travel between punches
   - an unregistered device
   - an entry left open past the limit (default 16 h)
6. Optional **trusted shop connection** (Settings → Clock-in verification → Trust this connection):
   - When GPS is too weak (desktop PCs have none; phones struggle inside steel buildings), a punch is still accepted if it arrives from the shop's own public internet address **and** the rough reading could be the site (the uncertainty circle reaches the site).
   - IPv4 is trusted as a single address; IPv6 as the /64 prefix, because every phone on the same Wi-Fi gets its own IPv6 address.
   - Each entry records `in_verified_by` / `out_verified_by` (`gps` or `shop_network`), shown in the review queue.
7. Optional **rotating entrance code**: a 6-digit TOTP-style code shown on `/kiosk` (and as a QR code) must be entered with each punch.
8. Rate limit: 6 attempts per minute per user. Idempotency keys stop double punches.

**Plain-language expectations:**
- This stops casual fraud: clocking in from home, from the road, or with a changed phone clock.
- A determined person with a modified phone or a "fake GPS" app can make *any* website believe they are on site. No web app can fully prevent that.
- Instead, suspicious punches are flagged so they are easy to catch and hard to repeat.
- The entrance code is the strongest practical defence, because it requires being physically in front of the screen.

The same explanation is shown to admins under Settings → Clock-in verification.

---

## Traveler (QR tracking)

A traveler follows one work order from receiving to shipping. Each step is
confirmed on a phone, and every confirmation is kept: nothing is ever edited
or deleted. It is **off until an admin turns it on** (Admin → Settings → Traveler).

**Route**

```
Material received → Released to saw → Cutting finished → Ready at workstation
                    └─── skipped when the work order is "Pre-cut" ───┘
  → (Received at milling, only if "Goes to milling") → Received for shipping → Shipped
```

- Turning isn't a traveler step: the OP1/OP2 counters stay the record of machining and show on the traveler.
- "Cutting finished" takes its piece count from the Saw log, so cuts are entered once.
- Parts can move in batches: a step can't get ahead of the step before it, and 40 of 100 can ship while the rest is still being made.
- A step is done when it reaches the order quantity, or when a supervisor closes it short. The steps after that then only need that many pieces.

**Who confirms what**

| Step | Who |
|---|---|
| Material received, Received for shipping, Shipped | Shipping & receiving department |
| Released to saw, Cutting finished | Saw department |
| Ready at workstation | Saw, Turning or Milling |
| Received at milling | Milling |
| Close short, undo, override (with a written reason) | Supervisors, admins, owner |

**Customer drawings with the QR**

On a work order page (supervisors, traveler on), **Upload customer drawing (PDF)**
stores the PDF the customer emailed. **Print with QR** adds CSR's header
(QTY, WO#, PO#, Material Grade, Material Size, Heat #) and the traveler QR to
the top of page 1, in the spots that are normally written by hand. The drawing
stays full size. If something is already printed there, the app offers a band
above the drawing instead. The uploaded file is never changed.

**New work order from a drawing**

Work orders → **New from drawing** (supervisors). Choose the drawing and,
optionally, the customer's PO. The app reads the text inside the PDFs, fills in
the work order and part, and shows where each value came from. A person checks
it and presses Create. No AI or outside service: the PDFs are read in the
browser, the drawing is saved with the work order, and the PO isn't stored.
Scans are pictures with no text, so nothing can be read from them. Uploading a
drawing to an existing work order offers to fill in only its blank fields.

Supervisors and up can confirm any step. Tick "Shipping & receiving" for people in Admin → Users.

**Links and QR codes.** The traveler lives at `/t/<8-character id>`. A printed QR adds `?k=<key>`.
- The key is a keyed hash, so it can't be guessed. It carries no job or personal details.
- Opening the link still needs you to be signed in to the company. After you sign in you land back on the traveler.
- Replacing a printout makes the old one show "This printout was replaced", with no buttons.
- **Printing** (supervisors): the traveler's or work order's **Print / QR** button. It offers a letter traveler sheet (black and white, QR top-right, paper-backup boxes) or a sheet of 6 QR stickers for existing paper work-order sheets and material tags. The QR can also be downloaded as PNG or SVG for label printers. Size is in Settings (default 1.5 in).
- **Replace QR** makes a new code; every older printout then shows "replaced". The QR always points to the live address (`NEXT_PUBLIC_SITE_URL`). On a local test PC it points to `localhost`, which a phone can't open.

**What a confirmation proves.** That a signed-in person tapped Confirm at that time; the time and the person are set by the server, not the phone. It doesn't prove the parts are really there or the count is right. No location is recorded. With the shared temporary password, anyone could sign in as anyone, so each person should set their own password before relying on it.

**Settings:** require clock-in to confirm; require heat/lot when receiving; require carrier and tracking when shipping.

**For developers:** the rules are in `features/traveler/route.ts` and, for the server, `app.traveler_state` / `public.traveler_scan`. Change both together: `tests/db/traveler.test.ts` compares them on 300 random histories. `traveler_events` is append-only (a trigger blocks update and delete).

## Adding a department module

Departments are data plus a registry entry. No core code changes.

1. Add the department row: append it to `app.init_organization()` in a new migration (for new organizations), and insert it for existing ones:
   ```sql
   insert into departments (organization_id, key, name, sort_order) select id, 'grinding', 'Grinding', 50 from organizations;
   ```
2. Register it in `features/registry.ts` (name, icon, base path, tabs, quick actions). The sidebar, mobile menu, dashboard quick actions and `/log` hub pick it up automatically.
3. Create `app/(app)/grinding/page.tsx`:
   ```tsx
   const ctx = await requireDepartment("grinding");
   return <DepartmentLogPage ctx={ctx} department="grinding" activeTab="pieces" />;
   ```
   That gives working piece logging immediately, using the shared `production_logs` table, job picker, progress totals, history, filters and CSV export.
4. Put department-specific tables in their own migration, with `organization_id`, composite foreign keys, RLS policies using `app.in_department(organization_id, 'grinding')`, and the audit trigger. The RLS suite covers them automatically.

Milling (`features/milling`) is a reference example: registered, with its own route, machine list and "being designed" notice, plus working piece logging.

---

## Known limits (v1)

- Imperial only. A `unit` is stored per record, so metric can be enabled later without migrating data.
- No offline mode. Writes are idempotent so a retry queue can be added.
- One active organization per session. Users can be members of several organizations, but there is no switcher UI yet.
- Maintenance covers the maintenance log and per-machine history only (see ASSUMPTIONS.md).

## Roadmap: opening to other machining companies

1. **Self-serve organization signup:** a public `/signup` that creates an organization and its owner, reusing `app.init_organization()`. Email verification, and an organization switcher in the top bar for people in several organizations.
2. **Billing hooks:** an `organization_subscriptions` table (plan, seats, status) fed by Stripe webhooks to a route handler. Enforce seat limits in the membership insert policy, and add read-only mode for lapsed accounts via an `app.org_active()` helper in RLS.
3. **Per-tenant branding:** logo and accent colour on `organizations`, injected as CSS variables (the whole theme already reskins from `globals.css` tokens). Optional custom domains mapped to organizations.
4. **Tenant admin tooling:** data export per organization, audit-log viewer, and an organization deletion workflow.
5. **Operations:** `pg_cron` jobs (stale entries, retention), per-tenant usage metrics, and a backup and restore runbook.
