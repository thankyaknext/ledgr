import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { deriveState, routeFor, EVENT_KINDS, type TravelerEvent, type TravelerInput } from "@/features/traveler/route";

const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const available = spawnSync("psql", [DB_URL, "-Atc", "select 1"], { encoding: "utf8", timeout: 5000 }).status === 0;

/** Small deterministic PRNG so failures are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function randomScenario(r: () => number): TravelerInput {
  const o = { requiresSaw: r() < 0.7, requiresMilling: r() < 0.4 };
  const route = routeFor(o);
  const ordered = 1 + Math.floor(r() * 20);
  const events: TravelerEvent[] = [];
  const n = Math.floor(r() * 14);
  for (let i = 0; i < n; i++) {
    const step = route[Math.floor(r() * route.length)]!;
    const kind = r() < 0.7 ? "confirm" : EVENT_KINDS[Math.floor(r() * EVENT_KINDS.length)]!;
    const qty = r() < 0.15 ? null : 1 + Math.floor(r() * ordered);
    events.push({ seq: i + 1, step, kind, quantity: qty });
  }
  return { ...o, ordered, sawTotal: Math.floor(r() * (ordered + 3)), events };
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

describe.skipIf(!available)("traveler (requires local Supabase)", () => {
  it("enforces append-only, permissions, idempotency, tokens and isolation in the database", () => {
    const out = execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-q", "-f", "supabase/tests/traveler.sql"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    expect(out).not.toContain("FAILED");
  });

  it("app.traveler_state matches deriveState() on 300 random scan histories", () => {
    const r = rng(20261216);
    const scenarios = Array.from({ length: 300 }, () => randomScenario(r));
    const lines = [
      "\\set QUIET on",
      "begin;",
      "create temp table out (i int, state jsonb);",
      "do $$ declare o uuid; u uuid := gen_random_uuid(); w uuid; p uuid; begin",
      "insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)",
      "  values (u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'trv-x@test.invalid', '', now(), '{}', '{}', now(), now());",
      "insert into public.organizations (name, slug) values ('X', 'trv-x-' || substr(md5(random()::text), 1, 6)) returning id into o;",
      "perform app.init_organization(o);",
    ];
    scenarios.forEach((s, i) => {
      lines.push(
        `insert into public.work_orders (organization_id, number, quantity_ordered, requires_saw, requires_milling) values (o, 'X-${i}', ${s.ordered}, ${s.requiresSaw}, ${s.requiresMilling}) returning id into w;`,
      );
      if (s.sawTotal > 0) {
        lines.push(`insert into public.parts (organization_id, work_order_id, name, part_number) values (o, w, 'P', 'P') returning id into p;`);
        lines.push(`insert into public.production_logs (organization_id, department, user_id, work_order_id, part_id, pieces) values (o, 'saw', u, w, p, ${s.sawTotal});`);
      }
      for (const e of s.events) {
        lines.push(
          `insert into public.traveler_events (organization_id, work_order_id, step, kind, user_id, quantity, exception_reason, client_event_id) values (o, w, ${q(e.step)}, ${q(e.kind)}, u, ${e.quantity ?? "null"}, ${e.kind === "confirm" ? "null" : "'test'"}, ${q(`xevent-${i}-${e.seq}`)});`,
        );
      }
      lines.push(`insert into out values (${i}, app.traveler_state(w));`);
    });
    lines.push("end $$;", "\\pset tuples_only on", "\\pset format unaligned", "select json_agg(state order by i) from out;", "rollback;");
    const out = execFileSync("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-q"], { input: lines.join("\n"), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const sql = JSON.parse(out.trim()) as unknown[];
    expect(sql).toHaveLength(scenarios.length);
    scenarios.forEach((s, i) => {
      expect({ i, state: sql[i] }).toEqual({ i, state: deriveState(s) });
    });
  });
});
