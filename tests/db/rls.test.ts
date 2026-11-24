import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

function dbAvailable(): boolean {
  const r = spawnSync("psql", [DB_URL, "-Atc", "select 1"], { encoding: "utf8", timeout: 5000 });
  return r.status === 0;
}

const available = dbAvailable();

describe.skipIf(!available)("row level security (requires local Supabase)", () => {
  it("isolates every organization-scoped table, RPC and storage path", () => {
    const out = execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-q", "-f", "supabase/tests/rls_isolation.sql"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(out).not.toContain("FAILED");
  });
});
