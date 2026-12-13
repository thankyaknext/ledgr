# Hosting ShopLedger (trial)

Three pieces, all with HTTPS (which phones need for location):

| Piece | Service | Cost |
|---|---|---|
| Database, logins, photos | Supabase | Free tier is fine for a trial (pauses after 7 days without use; no backups) |
| The app | Vercel | Hobby is free but for non-commercial use only; a shop trial should use Pro (it has a free trial period) |
| The address, e.g. `app.yourdomain.com` | Your domain registrar | Already owned |

You do everything below from the Windows PC that has the project (`C:\Users\<you>\ledgr`).

---

## Step 1: Supabase project

1. supabase.com → sign in (GitHub is easiest) → create an organization (Free plan).
2. **New project**:
   - Name: `shopledger`
   - Database password: **Generate**, then save it in a password manager
   - Region: **Canada (Central)**
   - Leave **Data API** on
3. Wait for it to finish (1–2 minutes).
4. Copy into a temporary note:
   - **Project URL** (Connect button, or Project Settings → Data API): `https://<ref>.supabase.co`. The `<ref>` part is the project ref.
   - **Keys** (Project Settings → API Keys). Use the **Legacy API Keys** tab if it exists: `anon` and `service_role`. Otherwise use the **Publishable** key and a **Secret** key.
   - The service_role / secret key is a master key. Never share it or put it in a public place.
5. In PowerShell, load the database structure:
   ```powershell
   cd $HOME\ledgr
   ```
   ```powershell
   git pull
   ```
   ```powershell
   npx supabase login
   ```
   ```powershell
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```
   ```powershell
   npx supabase db push --linked
   ```
   `link` asks for the database password. `db push` lists the migrations; answer `Y`. **Always include `--linked`**: without it, the Supabase tool (v3) pushes to the test database on your PC instead ("Target: local stack").

## Step 2: Supabase sign-in settings

Authentication section of the dashboard:
1. **Sign In / Providers**: turn **off** "Allow new users to sign up".
2. **URL Configuration**:
   - Site URL: `https://app.yourdomain.com`
   - Redirect URLs: add `https://app.yourdomain.com/**`
3. **Email templates:** Supabase won't let you edit them unless you set up custom SMTP, so skip this for now. The app works with the default emails.
4. Email: Supabase's built-in email is only for testing. It sends very few messages and may only deliver to your own Supabase team's addresses. For the trial, create staff with **temporary passwords** (not email invites). Add custom SMTP later (Authentication → Emails → SMTP) if you want invites and "forgot password" emails.

## Step 3: Vercel

1. vercel.com → sign up with GitHub → **Add New → Project** → import `thankyaknext/ledgr` (grant access to the repository if it isn't listed).
2. Framework: Next.js (detected). Leave the build settings as they are.
3. **Environment Variables** (before the first deploy):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key |
   | `NEXT_PUBLIC_SITE_URL` | `https://app.yourdomain.com` |
   | `DEVICE_HASH_SALT` | any long random text |

4. **Deploy**. Vercel builds the repository's default branch and gives you a `https://<name>.vercel.app` address.

## Step 4: Your domain

1. Vercel → Project → **Settings → Domains** → add `app.yourdomain.com`. Vercel shows the DNS record to create (normally a **CNAME** named `app`).
2. At your registrar's DNS settings for the domain:
   - delete any existing record named `app` (parking or forwarding)
   - add the record exactly as Vercel shows it
3. Wait until Vercel shows the domain as valid. That's usually minutes, occasionally up to a few hours. HTTPS is issued automatically.

## Step 5: First run and shop data

1. Open `https://app.yourdomain.com`. An empty database goes to **Set up your shop**. Enter the shop name, **your real email** and a password. This becomes the owner account.
2. Fill in the shop's machines, bays and work order with the setup script. Create a file named `.env.hosted` in the project folder:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=<service_role / secret key>
   ```
   Then run:
   ```powershell
   npm run setup:shop -- .env.hosted
   ```
   It adds the Lathe Bay and Milling Bay, Saw 1–2, L1–L21 (L19 retired) plus the Manual Lathe, WO-1539 / Top Sub M016328-01 with OP1 and OP2, and the staff (Jeffrey Penalba as supervisor; Justin Brunner and the operators) with the temporary password `fenix123` and `@csrmachine.test` sign-ins. The staff list is in `scripts/staff.ts`. It's safe to run again. `.env.hosted` is never uploaded to GitHub.
3. In the app (signed in as owner):
   - **Admin → Users**: check the staff list; add anyone new with **Add person → Temporary password**
   - Ask everyone to change `fenix123` under **Account** after their first sign-in
   - **Admin → Settings → Clock-in verification → Trust this connection**, from a device on the shop Wi-Fi
   - **Admin → Machines**: check the list; add mills when ready
4. On each phone: open the address → **Add to Home Screen**.

## Updating later

Code changes pushed to the default branch deploy automatically. If a change includes a new database migration, also run:
```powershell
npx supabase db push --linked
```

## Never run against the hosted database

`npm run db:seed`, `npm run db:fresh` and `npm run db:reset` are for your local copy only. They create demo data or wipe the database.
