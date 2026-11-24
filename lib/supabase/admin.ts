import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { publicEnv } from "@/lib/env";

/**
 * Service-role client. Bypasses RLS. Server-only (the "server-only" import makes
 * any client bundle that imports this fail to build). Use only for:
 *   - clock punches (the RPC is service_role-only so evidence cannot be forged)
 *   - inviting / creating users, first-run setup
 * Always authenticate and authorize the caller BEFORE using it.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY (server-only).");
  }
  return createClient<Database>(publicEnv.supabaseUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
