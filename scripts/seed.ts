/**
 * Seed for CSR Machine Inc. Works against local or hosted Supabase (Admin API).
 *
 *   npm run db:seed
 *
 * Re-running removes the previous seeded organization and its users first
 * (including the older "Northgate Precision" demo, if present).
 * Every seeded account uses the password in DEMO_PASSWORD below.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import type { Database } from "../lib/database.types";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}

const db = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

export const DEMO_PASSWORD = "Demo!Shop2026";
export const SEED_DOMAIN = "csrmachine.test";
const ORG = { name: "CSR Machine Inc.", slug: "csr-machine" };
/** Previously seeded data to clear out. */
const OLD_SLUGS = ["northgate-demo"];
const OLD_DOMAINS = ["demo.shopledger.test"];

// The two bays: north-up squares. "half" = centre to each side (Lathe 70 x 70 m, Milling 35 x 35 m).
const LATHE_BAY = { lat: 51.65106600144373, lng: -113.87798299312846, half: 35 };
const MILLING_BAY = { lat: 51.65052607696651, lng: -113.87791535517614, half: 17.5 };

/** The shop's turning department, L1–L21, with models. */
const LATHES: [string, string, "active" | "retired"][] = [
  ["L1", "Captain L370", "active"], ["L2", "Captain L370", "active"], ["L3", "Cadet", "active"],
  ["L4", "LB4000 EX", "active"], ["L5", "LB4000 EX", "active"], ["L6", "Captain L470", "active"],
  ["L7", "Captain L470", "active"], ["L8", "Captain L370", "active"], ["L9", "Captain L370", "active"],
  ["L10", "Captain L470", "active"], ["L11", "Captain L470", "active"], ["L12", "Cadet L1420", "active"],
  ["L13", "Cadet Twin Turret", "active"], ["L14", "Crown", "active"], ["L15", "LB35 Longbed", "active"],
  ["L16", "LB35 Shortbed", "active"], ["L17", "Captain L370", "active"], ["L18", "Crown L1060", "active"],
  ["L19", "Cadet Longbed", "retired"], ["L20", "Crown", "active"], ["L21", "Cadet L1420", "active"],
  ["Manual Lathe", "Manual lathe", "active"],
];

type Role = Database["public"]["Enums"]["app_role"];
const PEOPLE: { key: string; email: string; name: string; title: string; role: Role; departments: string[] }[] = [
  { key: "robert", email: `robert.katana@${SEED_DOMAIN}`, name: "Robert Katana", title: "CEO", role: "owner", departments: [] },
  { key: "jeffrey", email: `jeffrey.penalba@${SEED_DOMAIN}`, name: "Jeffrey Penalba", title: "Day Supervisor", role: "supervisor", departments: ["saw", "turning", "milling", "maintenance"] },
  { key: "justin", email: `justin.brunner@${SEED_DOMAIN}`, name: "Justin Brunner", title: "Machinist", role: "operator", departments: ["saw", "turning", "milling"] },
];

function must<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error || res.data === null) {
    throw new Error(`${what}: ${res.error?.message ?? "no data"}`);
  }
  return res.data as NonNullable<T>;
}

const HOUR = 3_600_000;
const now = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
/** Shop-local (America/Edmonton) time N days ago at hh:mm, as epoch ms. Never later than "now". */
function shopTime(daysAgo: number, hh: number, mm = 0): number {
  const d = new Date(now - daysAgo * 24 * HOUR);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton", year: "numeric", month: "2-digit", day: "2-digit", timeZoneName: "longOffset" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const offset = get("timeZoneName").replace("GMT", "") || "+00:00";
  const t = Date.parse(`${get("year")}-${get("month")}-${get("day")}T00:00:00${offset}`) + hh * HOUR + mm * 60_000;
  return Math.min(t, now - 5 * 60_000);
}
function jitter(center: { lat: number; lng: number }, meters: number): { lat: number; lng: number } {
  const dLat = ((Math.random() - 0.5) * 2 * meters) / 111_320;
  const dLng = ((Math.random() - 0.5) * 2 * meters) / (111_320 * Math.cos((center.lat * Math.PI) / 180));
  return { lat: +(center.lat + dLat).toFixed(7), lng: +(center.lng + dLng).toFixed(7) };
}
function weekday(daysAgo: number): boolean {
  const day = new Date(now - daysAgo * 24 * HOUR).getUTCDay();
  return day !== 0 && day !== 6;
}

async function cleanup() {
  for (const slug of [ORG.slug, ...OLD_SLUGS]) {
    const { data: org } = await db.from("organizations").select("id").eq("slug", slug).maybeSingle();
    if (!org) continue;
    // Child rows that reference profiles without cascade go first.
    for (const t of [
      "inspection_measurements", "inspection_records", "inspection_characteristics", "shim_logs", "setup_photos",
      "insert_changes", "maintenance_logs", "cut_details", "production_logs", "setups", "tools",
    ] as const) {
      await db.from(t).delete().eq("organization_id", org.id);
    }
    await db.from("organizations").delete().eq("id", org.id);
  }
  const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
  for (const u of list?.users ?? []) {
    if ([SEED_DOMAIN, ...OLD_DOMAINS].some((d) => u.email?.endsWith(`@${d}`))) await db.auth.admin.deleteUser(u.id);
  }
}

async function main() {
  console.log("Cleaning previous seed data…");
  await cleanup();

  console.log("Staff…");
  const users: Record<string, string> = {};
  for (const p of PEOPLE) {
    const { data, error } = await db.auth.admin.createUser({ email: p.email, password: DEMO_PASSWORD, email_confirm: true, user_metadata: { full_name: p.name } });
    if (error || !data.user) throw new Error(`createUser ${p.key}: ${error?.message}`);
    users[p.key] = data.user.id;
  }
  const U = (k: string) => users[k]!;

  console.log("Organization…");
  const org = must(await db.from("organizations").insert({ name: ORG.name, slug: ORG.slug }).select().single(), "org");
  const orgId = org.id;
  {
    const { error } = await db.rpc("init_organization_defaults", { p_org: orgId });
    if (error) throw new Error(`defaults: ${error.message}`);
  }
  for (const p of PEOPLE) {
    const m = must(
      await db.from("memberships").insert({ organization_id: orgId, user_id: U(p.key), role: p.role, job_title: p.title }).select("id").single(),
      "membership",
    );
    if (p.departments.length) {
      must(await db.from("membership_departments").insert(p.departments.map((d) => ({ organization_id: orgId, membership_id: m.id, department: d }))).select(), "departments");
    }
    await db.from("profiles").update({ last_org_id: orgId, privacy_ack_at: iso(now - 30 * 24 * HOUR) }).eq("id", U(p.key));
  }

  console.log("Sites…");
  const sites = must(
    await db
      .from("sites")
      .insert([
        { organization_id: orgId, name: "Lathe Bay", lat: LATHE_BAY.lat, lng: LATHE_BAY.lng, radius_m: LATHE_BAY.half, shape: "square", created_by: U("robert") },
        { organization_id: orgId, name: "Milling Bay", lat: MILLING_BAY.lat, lng: MILLING_BAY.lng, radius_m: MILLING_BAY.half, shape: "square", created_by: U("robert") },
      ])
      .select(),
    "sites",
  );
  const latheSite = sites.find((s) => s.name === "Lathe Bay")!;

  console.log("Machines…");
  const machineRows = must(
    await db
      .from("machines")
      .insert([
        { organization_id: orgId, department: "saw", name: "Saw 1", machine_type: "Hyd-Mech SA23" },
        { organization_id: orgId, department: "saw", name: "Saw 2", machine_type: "Hyd-Mech SA23" },
        ...LATHES.map(([name, model, status]) => ({ organization_id: orgId, department: "turning", name, machine_type: model, status })),
        { organization_id: orgId, department: "milling", name: "Mill 1", machine_type: "3-axis VMC" },
      ], { defaultToNull: false })
      .select(),
    "machines",
  );
  const M = Object.fromEntries(machineRows.map((m) => [m.name, m.id])) as Record<string, string>;

  console.log("Work order WO-1539…");
  const wo = must(
    await db
      .from("work_orders")
      .insert({ organization_id: orgId, number: "WO-1539", customer: "Tryton Tool Services", due_date: iso(now + 10 * 24 * HOUR).slice(0, 10), status: "in_progress", quantity_ordered: 100 })
      .select()
      .single(),
    "work order",
  );
  const part = must(
    await db
      .from("parts")
      .insert({ organization_id: orgId, work_order_id: wo.id, name: "Top Sub", part_number: "M016328-01", material: "4145H MOD", operations: ["OP1", "OP2"] })
      .select()
      .single(),
    "part",
  );

  console.log("Saw cuts…");
  const cuts = [
    { who: "justin", daysAgo: 7, hh: 7, pieces: 40 },
    { who: "jeffrey", daysAgo: 6, hh: 13, pieces: 35 },
    { who: "justin", daysAgo: 5, hh: 7, pieces: 25 },
  ];
  for (const c of cuts) {
    const log = must(
      await db
        .from("production_logs")
        .insert({ organization_id: orgId, department: "saw", user_id: U(c.who), work_order_id: wo.id, part_id: part.id, machine_id: M["Saw 1"]!, pieces: c.pieces, logged_at: iso(shopTime(c.daysAgo, c.hh, 40)) })
        .select("id")
        .single(),
      "saw log",
    );
    must(
      await db.from("cut_details").insert({ log_id: log.id, organization_id: orgId, shape: "round", unit: "in", diameter: 6.75, length: 25.25, material_grade: "4145H MOD", heat_lot: "H-24117" }).select(),
      "cut details",
    );
  }

  console.log("Setups OP1 & OP2…");
  const op1Layout = [
    { station: "T01", tool: "OD rough CNMG 643", offset: "X wear -0.0006" },
    { station: "T02", tool: "OD finish DNMG 442", offset: "" },
    { station: "T04", tool: "Thread, 4 TPI V-0.038R", offset: "Spring pass x2" },
    { station: "T05", tool: "Boring bar 1.25", offset: "X wear +0.0004" },
  ];
  const op1 = must(
    await db
      .from("setups")
      .insert({
        organization_id: orgId, part_id: part.id, work_order_id: wo.id, machine_id: M["L1"]!, part_number: "M016328-01", operation: "OP1",
        setup_date: iso(shopTime(5, 8)).slice(0, 10), set_up_by: U("justin"), started_at: iso(shopTime(5, 8, 0)), ended_at: iso(shopTime(5, 9, 25)),
        chuck: "15 in 3-jaw hydraulic", jaw_type: "Soft jaws", jaw_bore_size: 6.75, tailstock: false, steady_rest: true, stick_out: 14.5,
        stop_position: "Spider stop, Z-14.500", program_name: "O1539", program_revision: "A", tool_layout: op1Layout,
        notes: "OP1: face, turn OD, bore, cut box connection. Steady rest at 9.0 in from jaws.", status: "final",
      })
      .select()
      .single(),
    "op1 setup",
  );
  const op2 = must(
    await db
      .from("setups")
      .insert({
        organization_id: orgId, part_id: part.id, work_order_id: wo.id, machine_id: M["L2"]!, part_number: "M016328-01", operation: "OP2",
        setup_date: iso(shopTime(3, 7)).slice(0, 10), set_up_by: U("jeffrey"), started_at: iso(shopTime(3, 7, 0)), ended_at: iso(shopTime(3, 8, 10)),
        chuck: "15 in 3-jaw hydraulic", jaw_type: "Soft jaws bored to 6.500", jaw_bore_size: 6.5, tailstock: false, steady_rest: true, stick_out: 12.0,
        stop_position: "Locate on OP1 shoulder", program_name: "O1540", program_revision: "A",
        tool_layout: [
          { station: "T01", tool: "OD rough CNMG 643", offset: "" },
          { station: "T03", tool: "Thread, 4 TPI V-0.038R", offset: "Z wear +0.0020" },
        ],
        notes: "OP2: flip, face to length, turn pin, cut pin connection.", status: "final",
      })
      .select()
      .single(),
    "op2 setup",
  );

  console.log("Production OP1 & OP2…");
  const runs: { who: string; op: "OP1" | "OP2"; daysAgo: number; hh: number; pieces: number }[] = [
    { who: "justin", op: "OP1", daysAgo: 5, hh: 14, pieces: 12 },
    { who: "justin", op: "OP1", daysAgo: 4, hh: 11, pieces: 16 },
    { who: "jeffrey", op: "OP1", daysAgo: 4, hh: 15, pieces: 10 },
    { who: "justin", op: "OP1", daysAgo: 3, hh: 11, pieces: 15 },
    { who: "jeffrey", op: "OP2", daysAgo: 3, hh: 14, pieces: 8 },
    { who: "jeffrey", op: "OP1", daysAgo: 2, hh: 10, pieces: 12 },
    { who: "justin", op: "OP2", daysAgo: 2, hh: 14, pieces: 11 },
    { who: "justin", op: "OP1", daysAgo: 1, hh: 10, pieces: 13 },
    { who: "jeffrey", op: "OP2", daysAgo: 1, hh: 14, pieces: 14 },
    { who: "justin", op: "OP2", daysAgo: 1, hh: 16, pieces: 9 },
  ];
  for (const r of runs) {
    must(
      await db
        .from("production_logs")
        .insert({
          organization_id: orgId, department: "turning", operation: r.op, user_id: U(r.who), work_order_id: wo.id, part_id: part.id,
          machine_id: r.op === "OP1" ? M["L1"]! : M["L2"]!, setup_id: r.op === "OP1" ? op1.id : op2.id,
          pieces: r.pieces, logged_at: iso(shopTime(r.daysAgo, r.hh, 30)),
        })
        .select(),
      "turning log",
    );
  }

  console.log("Tools & inserts…");
  const toolRows = must(
    await db
      .from("tools")
      .insert([
        { organization_id: orgId, machine_id: M["L1"]!, station: "T01", description: "OD rough 80°", holder: "MCLNR 2525M16", operation: "od_rough", default_insert: "CNMG 643", edges_per_insert: 4, expected_life_pieces: 30 },
        { organization_id: orgId, machine_id: M["L1"]!, station: "T02", description: "OD finish 55°", holder: "MDJNR 2525M15", operation: "od_finish", default_insert: "DNMG 442", edges_per_insert: 4, expected_life_pieces: 50 },
        { organization_id: orgId, machine_id: M["L1"]!, station: "T04", description: "Box thread 4 TPI", holder: "Thread bar 1.5", operation: "thread", default_insert: "4 TPI V-0.038R", edges_per_insert: 3, expected_life_pieces: 40 },
        { organization_id: orgId, machine_id: M["L1"]!, station: "T05", description: "Boring bar 1.25", holder: "S20S-SCLCR3", operation: "bore", default_insert: "CCMT 32.52", edges_per_insert: 2, expected_life_pieces: 60 },
        { organization_id: orgId, machine_id: M["L2"]!, station: "T01", description: "OD rough 80°", holder: "MCLNR 2525M16", operation: "od_rough", default_insert: "CNMG 643", edges_per_insert: 4, expected_life_pieces: 30 },
        { organization_id: orgId, machine_id: M["L2"]!, station: "T03", description: "Pin thread 4 TPI", holder: "SER 2525M", operation: "thread", default_insert: "4 TPI V-0.038R", edges_per_insert: 3, expected_life_pieces: 40 },
      ])
      .select(),
    "tools",
  );
  const T = (machine: string, station: string) => toolRows.find((t) => t.machine_id === M[machine] && t.station === station)!;
  const changes = [
    { tool: T("L1", "T01"), daysAgo: 5.2, edge: 1, kind: "new_insert", reason: "planned", who: "justin" },
    { tool: T("L1", "T01"), daysAgo: 3.6, edge: 2, kind: "index", reason: "worn", who: "justin" },
    { tool: T("L1", "T01"), daysAgo: 1.9, edge: 3, kind: "index", reason: "worn", who: "jeffrey" },
    { tool: T("L1", "T02"), daysAgo: 5.2, edge: 1, kind: "new_insert", reason: "planned", who: "justin" },
    { tool: T("L1", "T04"), daysAgo: 5.2, edge: 1, kind: "new_insert", reason: "planned", who: "justin" },
    { tool: T("L1", "T04"), daysAgo: 2.3, edge: 2, kind: "index", reason: "chipped", who: "jeffrey" },
    { tool: T("L1", "T05"), daysAgo: 5.2, edge: 1, kind: "new_insert", reason: "planned", who: "justin" },
    { tool: T("L2", "T01"), daysAgo: 3.2, edge: 1, kind: "new_insert", reason: "planned", who: "jeffrey" },
    { tool: T("L2", "T01"), daysAgo: 0.9, edge: 2, kind: "index", reason: "worn", who: "jeffrey" },
    { tool: T("L2", "T03"), daysAgo: 3.2, edge: 1, kind: "new_insert", reason: "planned", who: "jeffrey" },
  ] as const;
  must(
    await db
      .from("insert_changes")
      .insert(
        changes.map((c) => ({
          organization_id: orgId, tool_id: c.tool.id, machine_id: c.tool.machine_id, changed_by: U(c.who), changed_at: iso(now - c.daysAgo * 24 * HOUR),
          kind: c.kind, insert_designation: c.tool.default_insert ?? "Insert", grade: c.tool.operation === "thread" ? "VP15TF" : "GC4325",
          nose_radius: c.tool.operation === "od_finish" ? 0.0313 : c.tool.operation === "od_rough" ? 0.0625 : null,
          edge_number: c.edge, edges_total: c.tool.edges_per_insert, reason: c.reason, work_order_id: wo.id, part_id: part.id,
        })),
        { defaultToNull: false },
      )
      .select(),
    "insert changes",
  );

  console.log("Daily machine checklists…");
  const localDate = (daysAgo: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now - daysAgo * 24 * HOUR));
  const CHECK_KEYS = [
    ["spindle_oil", "Spindle oil"], ["hydraulic_oil", "Hydraulic oil"], ["coolant", "Coolant"], ["waylube", "Way lube"],
    ["conveyor", "Conveyor working"], ["slides", "Check slides"], ["lights", "Lights working"],
  ] as const;
  const checkItems = (overrides: Partial<Record<(typeof CHECK_KEYS)[number][0], "ok" | "fixed" | "issue">> = {}) =>
    CHECK_KEYS.map(([key, label]) => ({ key, label, status: overrides[key] ?? "ok" }));
  const checks: Database["public"]["Tables"]["machine_checks"]["Insert"][] = [];
  for (let d = 9; d >= 1; d--) {
    if (!weekday(d)) continue;
    checks.push({ organization_id: orgId, machine_id: M["L1"]!, check_date: localDate(d), checked_by: U("justin"), checked_at: iso(shopTime(d, 6, 52)),
      items: checkItems(d === 4 ? { coolant: "fixed" } : {}), notes: d === 4 ? "Coolant topped up, concentration 7%." : null });
    checks.push({ organization_id: orgId, machine_id: M["L2"]!, check_date: localDate(d), checked_by: U("jeffrey"), checked_at: iso(shopTime(d, 6, 40)),
      items: checkItems(d === 2 ? { slides: "issue" } : d === 5 ? { waylube: "fixed" } : {}),
      notes: d === 2 ? "Steady rest roller noisy, booked repair." : d === 5 ? "Way lube reservoir was low." : null,
      ...(d === 2 ? { cleared_by: U("jeffrey"), cleared_at: iso(shopTime(d, 7, 35)), clear_note: "Replaced steady rest roller bearing, ran test part OK." } : {}) });
  }
  // Today: L1 is checked, L2 still needs its check before anyone runs it.
  checks.push({ organization_id: orgId, machine_id: M["L1"]!, check_date: localDate(0), checked_by: U("justin"), checked_at: iso(shopTime(0, 6, 50)), items: checkItems() });
  must(await db.from("machine_checks").insert(checks, { defaultToNull: false }).select("id"), "machine checks");

  console.log("Shims…");
  must(
    await db
      .from("shim_logs")
      .insert([
        { organization_id: orgId, machine_id: M["L1"]!, tool_id: T("L1", "T04").id, setup_id: op1.id, work_order_id: wo.id, part_id: part.id, location: "center_height", items: [{ thickness: 0.003, quantity: 1 }, { thickness: 0.002, quantity: 1 }], reason: "Thread bar below center", recorded_by: U("justin"), recorded_at: iso(shopTime(5, 9, 10)) },
        { organization_id: orgId, machine_id: M["L2"]!, tool_id: T("L2", "T03").id, setup_id: op2.id, work_order_id: wo.id, part_id: part.id, location: "tool_height", items: [{ thickness: 0.005, quantity: 1 }], reason: "Pin thread flank finish", recorded_by: U("jeffrey"), recorded_at: iso(shopTime(3, 8, 0)) },
      ])
      .select(),
    "shims",
  );

  console.log("Inspection plan & records…");
  const chars = must(
    await db
      .from("inspection_characteristics")
      .insert([
        { organization_id: orgId, part_number: "M016328-01", balloon: "1", name: "Body OD", nominal: 6.5, lower_tol: -0.01, upper_tol: 0.01, instrument: "micrometer", is_first_run: true, is_tight_tolerance: true, check_every_n: 20, sort_order: 1 },
        { organization_id: orgId, part_number: "M016328-01", balloon: "2", name: "Bore ID", nominal: 2.812, lower_tol: 0, upper_tol: 0.015, instrument: "bore gauge", is_first_run: true, is_tight_tolerance: true, check_every_n: 10, sort_order: 2 },
        { organization_id: orgId, part_number: "M016328-01", balloon: "3", name: "Overall length", nominal: 24, lower_tol: -0.03, upper_tol: 0.03, instrument: "caliper", is_first_run: true, is_tight_tolerance: false, sort_order: 3 },
        { organization_id: orgId, part_number: "M016328-01", balloon: "4", name: "Box counterbore", nominal: 5.234, lower_tol: -0.005, upper_tol: 0.005, instrument: "bore gauge", is_first_run: true, is_tight_tolerance: false, sort_order: 4 },
      ], { defaultToNull: false })
      .select(),
    "characteristics",
  );
  const C = (name: string) => chars.find((c) => c.name === name)!.id;
  async function inspect(o: { type: "first_run" | "tight_tolerance"; setup: string; machine: string; who: string; piece: number; at: number; values: [string, number, string?][]; approve?: string; ack?: string }) {
    const rec = must(
      await db
        .from("inspection_records")
        .insert({ organization_id: orgId, type: o.type, work_order_id: wo.id, part_id: part.id, machine_id: M[o.machine]!, setup_id: o.setup, inspected_by: U(o.who), inspected_at: iso(o.at), piece_number: o.piece })
        .select("id")
        .single(),
      "record",
    );
    const ms = must(
      await db
        .from("inspection_measurements")
        .insert(o.values.map(([n, v, note]) => ({ organization_id: orgId, record_id: rec.id, characteristic_id: C(n), measured: v, note: note ?? null })), { defaultToNull: false })
        .select(),
      "measurements",
    );
    if (o.ack) {
      for (const m of ms.filter((x) => x.result === "fail")) {
        await db.from("inspection_measurements").update({ acknowledged_by: U(o.ack), acknowledged_at: iso(o.at + HOUR / 2) }).eq("id", m.id);
      }
    }
    if (o.approve) await db.from("inspection_records").update({ approved_by: U(o.approve), approved_at: iso(o.at + HOUR / 2) }).eq("id", rec.id);
  }
  await inspect({ type: "first_run", setup: op1.id, machine: "L1", who: "justin", piece: 1, at: shopTime(5, 9, 50),
    values: [["Body OD", 6.502], ["Bore ID", 2.8165], ["Overall length", 24.01], ["Box counterbore", 5.2345]], approve: "jeffrey" });
  await inspect({ type: "first_run", setup: op2.id, machine: "L2", who: "jeffrey", piece: 1, at: shopTime(3, 8, 40),
    values: [["Body OD", 6.501], ["Overall length", 24.004]], approve: "robert" });
  // Bore drifting upward on OP1: shows on the trend chart, one value out of tolerance (acknowledged).
  const bore = [2.8158, 2.8166, 2.8174, 2.8189, 2.8203, 2.8226, 2.8262, 2.8275, 2.8241];
  for (let i = 0; i < bore.length; i++) {
    const v = bore[i]!;
    await inspect({
      type: "tight_tolerance", setup: op1.id, machine: "L1", who: i % 3 === 1 ? "jeffrey" : "justin", piece: 10 * (i + 1),
      at: shopTime(5 - Math.floor(i / 2), 11 + (i % 2) * 3),
      values: [["Bore ID", v, v > 2.827 ? "Bore oversize 0.0005. Indexed T05 boring insert, next piece 2.8241." : undefined], ["Body OD", 6.501 - i * 0.0004]],
      ack: v > 2.827 ? "jeffrey" : undefined,
    });
  }

  console.log("Time entries…");
  const entries: Database["public"]["Tables"]["time_entries"]["Insert"][] = [];
  const device = (who: string) => `seed-device-${who}`;
  const shifts: Record<string, [number, number, number, number]> = { justin: [6, 45, 15, 15], jeffrey: [6, 30, 15, 30], robert: [8, 0, 16, 30] };
  for (let d = 13; d >= 1; d--) {
    if (!weekday(d)) continue;
    for (const who of Object.keys(shifts)) {
      const [ih, im, oh, om] = shifts[who]!;
      const pIn = jitter(LATHE_BAY, 20);
      const pOut = jitter(LATHE_BAY, 20);
      if (who === "justin" && d === 6) {
        // Flagged for review: an unknown phone reporting a too-perfect position.
        entries.push({
          organization_id: orgId, user_id: U(who), site_id: latheSite.id, status: "needs_review", clock_in_at: iso(shopTime(d, ih, im + 3)), clock_out_at: iso(shopTime(d, oh, om)),
          in_lat: LATHE_BAY.lat, in_lng: LATHE_BAY.lng, in_accuracy_m: 1, in_distance_m: 0, in_user_agent: "Mozilla/5.0 (Linux; Android 14; SM-A146W) Chrome/131 Mobile", in_device_hash: "seed-device-unknown",
          out_site_id: latheSite.id, out_lat: LATHE_BAY.lat, out_lng: LATHE_BAY.lng, out_accuracy_m: 1, out_distance_m: 0, flags: ["new_device", "perfect_accuracy", "missing_sensor_fields"],
        });
        continue;
      }
      entries.push({
        organization_id: orgId, user_id: U(who), site_id: latheSite.id, status: "closed",
        clock_in_at: iso(shopTime(d, ih, im + Math.floor(Math.random() * 10))), clock_out_at: iso(shopTime(d, oh, om + Math.floor(Math.random() * 15))),
        in_lat: pIn.lat, in_lng: pIn.lng, in_accuracy_m: 6 + Math.round(Math.random() * 18), in_altitude: 1040 + Math.random() * 4, in_distance_m: 5 + Math.random() * 20,
        in_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", in_device_hash: device(who),
        out_site_id: latheSite.id, out_lat: pOut.lat, out_lng: pOut.lng, out_accuracy_m: 8 + Math.round(Math.random() * 15), out_altitude: 1041, out_distance_m: 20,
        out_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", out_device_hash: device(who),
      });
    }
  }
  // Justin and Jeffrey are on the clock now; Robert is not.
  for (const who of ["justin", "jeffrey"]) {
    const p = jitter(LATHE_BAY, 15);
    entries.push({
      organization_id: orgId, user_id: U(who), site_id: latheSite.id, status: "open", clock_in_at: iso(Math.min(now - HOUR, shopTime(0, 6, 40))),
      in_lat: p.lat, in_lng: p.lng, in_accuracy_m: 11, in_altitude: 1041, in_distance_m: 25,
      in_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148", in_device_hash: device(who),
    });
  }
  must(await db.from("time_entries").insert(entries, { defaultToNull: false }).select("id"), "time entries");
  must(
    await db.from("user_devices").insert(Object.keys(shifts).map((w) => ({ organization_id: orgId, user_id: U(w), device_hash: device(w), user_agent: "Seeded iPhone" }))).select(),
    "devices",
  );

  console.log("Maintenance…");
  must(
    await db
      .from("maintenance_logs")
      .insert([
        { organization_id: orgId, machine_id: M["Saw 1"]!, performed_on: iso(now - 8 * 24 * HOUR).slice(0, 10), type: "scheduled", description: "New blade before WO-1539 (1-1/4 x 0.042, 2/3 TPI). Checked blade tracking and guides.", technician_id: U("jeffrey"), downtime_minutes: 40 },
        { organization_id: orgId, machine_id: M["L1"]!, performed_on: iso(now - 6 * 24 * HOUR).slice(0, 10), type: "lubrication", description: "Way lube topped up, chuck greased, coolant at 7%.", technician_id: U("jeffrey"), downtime_minutes: 20 },
        { organization_id: orgId, machine_id: M["L2"]!, performed_on: iso(now - 2 * 24 * HOUR).slice(0, 10), type: "repair", description: "Steady rest roller bearing noisy. Replaced bearing, re-centred rest.", technician_id: U("jeffrey"), downtime_minutes: 45 },
      ])
      .select(),
    "maintenance",
  );

  console.log(`\nDone. ${ORG.name} accounts (password: ${DEMO_PASSWORD}):`);
  for (const p of PEOPLE) console.log(`  ${p.title.padEnd(15)} ${p.email}  (${p.name}, ${p.role})`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
