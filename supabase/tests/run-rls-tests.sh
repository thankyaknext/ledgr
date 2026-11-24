#!/usr/bin/env bash
# Runs the SQL tenant-isolation suite against the database in SUPABASE_DB_URL
# (defaults to the local Supabase stack).
set -euo pipefail
cd "$(dirname "$0")/../.."
if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
DB_URL="${SUPABASE_DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
for f in supabase/tests/*.sql; do
  echo "→ $f"
  psql "$DB_URL" -v ON_ERROR_STOP=1 -q -f "$f"
done
