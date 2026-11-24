/**
 * Demo seed. Works against local or hosted Supabase (uses the Admin API).
 *
 *   npm run db:seed
 *
 * Re-running removes the previous demo organization and demo users first.
 * Every demo account uses the password in DEMO_PASSWORD below.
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
export const DEMO_DOMAIN = "demo.shopledger.test";
const ORG_SLUG = "northgate-demo";

// Main shop: an industrial lot in Nisku, Alberta (fictional business).
const SHOP = { lat: 53.33652, lng: -113.53088 };

type Role = Database["public"]["Enums"]["app_role"];
const PEOPLE: { key: string; name: string; role: Role; departments: string[] }[] = [
  { key: "owner", name: "Dana Whitford", role: "owner", departments: [] },
  { key: "admin", name: "Priya Natarajan", role: "admin", departments: [] },
  { key: "supervisor", name: "Marcus Lee", role: "supervisor", departments: ["cutter", "turning"] },
  { key: "supervisor2", name: "Elena Kovacs", role: "supervisor", departments: ["milling", "maintenance"] },
  { key: "cutter", name: "Sam Ortiz", role: "operator", departments: ["cutter"] },
  { key: "turner", name: "Jordan Blake", role: "operator", departments: ["turning"] },
  { key: "turner2", name: "Aiyana Redcrow", role: "operator", departments: ["turning", "cutter"] },
  { key: "tech", name: "Tomás Ruiz", role: "operator", departments: ["maintenance", "milling"] },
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
/** Shop-local (America/Edmonton) time N days ago at hh:mm, as epoch ms. */
function shopTime(daysAgo: number, hh: number, mm = 0): number {
  const d = new Date(now - daysAgo * 24 * HOUR);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton", year: "numeric", month: "2-digit", day: "2-digit", timeZoneName: "longOffset" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const offset = get("timeZoneName").replace("GMT", "") || "+00:00";
  return Date.parse(`${get("year")}-${get("month")}-${get("day")}T00:00:00${offset}`) + hh * HOUR + mm * 60_000;
}
function jitter(meters: number): { lat: number; lng: number } {
  const dLat = ((Math.random() - 0.5) * 2 * meters) / 111_320;
  const dLng = ((Math.random() - 0.5) * 2 * meters) / (111_320 * Math.cos((SHOP.lat * Math.PI) / 180));
  return { lat: +(SHOP.lat + dLat).toFixed(7), lng: +(SHOP.lng + dLng).toFixed(7) };
}
function weekday(daysAgo: number): boolean {
  const day = new Date(now - daysAgo * 24 * HOUR).getUTCDay();
  return day !== 0 && day !== 6;
}

async function cleanup() {
  const { data: org } = await db.from("organizations").select("id").eq("slug", ORG_SLUG).maybeSingle();
  if (org) {
    // Delete child rows that reference profiles without cascade first.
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
    if (u.email?.endsWith(`@${DEMO_DOMAIN}`)) await db.auth.admin.deleteUser(u.id);
  }
}

async function main() {
  console.log("Cleaning previous demo data…");
  await cleanup();

  console.log("Creating users…");
  const users: Record<string, string> = {};
  for (const p of PEOPLE) {
    const { data, error } = await db.auth.admin.createUser({
      email: `${p.key}@${DEMO_DOMAIN}`,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: p.name },
    });
    if (error || !data.user) throw new Error(`createUser ${p.key}: ${error?.message}`);
    users[p.key] = data.user.id;
  }

  console.log("Creating organization…");
  const org = must(
    await db.from("organizations").insert({ name: "Northgate Precision (Demo)", slug: ORG_SLUG }).select().single(),
    "org",
  );
  const orgId = org.id;
  // init defaults (settings, secrets, departments) through the same path real orgs use.
  {
    const { error } = await db.rpc("init_organization_defaults", { p_org: orgId });
    if (error) throw new Error(`defaults: ${error.message}`);
  }

  for (const p of PEOPLE) {
    const m = must(
      await db
        .from("memberships")
        .insert({ organization_id: orgId, user_id: users[p.key]!, role: p.role })
        .select("id")
        .single(),
      "membership",
    );
    if (p.departments.length) {
      must(
        await db
          .from("membership_departments")
          .insert(p.departments.map((d) => ({ organization_id: orgId, membership_id: m.id, department: d })))
          .select(),
        "membership_departments",
      );
    }
    await db.from("profiles").update({ last_org_id: orgId, privacy_ack_at: iso(now - 30 * 24 * HOUR) }).eq("id", users[p.key]!);
  }

  console.log("Sites…");
  const site = must(
    await db
      .from("sites")
      .insert([
        { organization_id: orgId, name: "Main Shop", lat: SHOP.lat, lng: SHOP.lng, radius_m: 120, created_by: users.admin },
        { organization_id: orgId, name: "Office", lat: 53.33891, lng: -113.52702, radius_m: 60, created_by: users.admin },
      ], { defaultToNull: false })
      .select(),
    "sites",
  )[0]!;

  console.log("Machines…");
  const machineRows = must(
    await db
      .from("machines")
      .insert([
        { organization_id: orgId, department: "cutter", name: "Saw 1", machine_type: "Automatic horizontal band saw" },
        { organization_id: orgId, department: "cutter", name: "Saw 2", machine_type: "Manual vertical band saw" },
        { organization_id: orgId, department: "turning", name: "Lathe 1", machine_type: "CNC lathe, 8 in chuck" },
        { organization_id: orgId, department: "turning", name: "Lathe 2", machine_type: "CNC lathe, 10 in chuck, bar feeder" },
        { organization_id: orgId, department: "turning", name: "Lathe 3", machine_type: "CNC lathe, sub-spindle", status: "down" },
        { organization_id: orgId, department: "milling", name: "Mill 1", machine_type: "3-axis VMC" },
        { organization_id: orgId, department: "milling", name: "Mill 2", machine_type: "4-axis VMC" },
      ], { defaultToNull: false })
      .select(),
    "machines",
  );
  const M = Object.fromEntries(machineRows.map((m) => [m.name, m.id])) as Record<string, string>;

  console.log("Work orders & parts…");
  const woRows = must(
    await db
      .from("work_orders")
      .insert([
        { organization_id: orgId, number: "WO-24018", customer: "Prairie Hydraulics", due_date: iso(now - 20 * 24 * HOUR).slice(0, 10), status: "completed", quantity_ordered: 40 },
        { organization_id: orgId, number: "WO-24051", customer: "Prairie Hydraulics", due_date: iso(now + 6 * 24 * HOUR).slice(0, 10), status: "in_progress", quantity_ordered: 120 },
        { organization_id: orgId, number: "WO-24055", customer: "Boreal Pump & Valve", due_date: iso(now + 10 * 24 * HOUR).slice(0, 10), status: "in_progress", quantity_ordered: 250 },
        { organization_id: orgId, number: "WO-24060", customer: "Athabasca Drilling Supply", due_date: iso(now + 18 * 24 * HOUR).slice(0, 10), status: "open", quantity_ordered: 16 },
        { organization_id: orgId, number: "WO-24062", customer: "Redwater Fabrication", due_date: iso(now + 25 * 24 * HOUR).slice(0, 10), status: "open", quantity_ordered: 60 },
      ], { defaultToNull: false })
      .select(),
    "work_orders",
  );
  const WO = Object.fromEntries(woRows.map((w) => [w.number, w.id])) as Record<string, string>;
  const partRows = must(
    await db
      .from("parts")
      .insert([
        { organization_id: orgId, work_order_id: WO["WO-24018"]!, name: "Hydraulic piston rod", part_number: "HP-1180", revision: "C", material: "4140 HT" },
        { organization_id: orgId, work_order_id: WO["WO-24051"]!, name: "Hydraulic piston rod", part_number: "HP-1180", revision: "C", material: "4140 HT" },
        { organization_id: orgId, work_order_id: WO["WO-24051"]!, name: "Gland nut", part_number: "HP-1181", revision: "A", material: "1045", quantity: 120 },
        { organization_id: orgId, work_order_id: WO["WO-24055"]!, name: "Valve stem", part_number: "VS-220", revision: "B", material: "316 SS" },
        { organization_id: orgId, work_order_id: WO["WO-24060"]!, name: "Drill collar sub", part_number: "DC-410", revision: "A", material: "4145H MOD" },
        { organization_id: orgId, work_order_id: WO["WO-24062"]!, name: "Flanged bushing", part_number: "BU-075", revision: "D", material: "932 bronze" },
      ], { defaultToNull: false })
      .select(),
    "parts",
  );
  const P = (wo: string, pn: string) => partRows.find((p) => p.work_order_id === WO[wo] && p.part_number === pn)!.id;

  console.log("Production logs…");
  type Cut = Database["public"]["Tables"]["cut_details"]["Insert"];
  const cutPlans: { wo: string; pn: string; who: string; machine: string; daysAgo: number; hh: number; pieces: number; cut: Omit<Cut, "log_id" | "organization_id"> }[] = [
    { wo: "WO-24018", pn: "HP-1180", who: "cutter", machine: "Saw 1", daysAgo: 24, hh: 8, pieces: 40, cut: { shape: "round", diameter: 1.375, length: 6.25, material_grade: "4140 HT", heat_lot: "H-88213" } },
    { wo: "WO-24051", pn: "HP-1180", who: "cutter", machine: "Saw 1", daysAgo: 6, hh: 8, pieces: 50, cut: { shape: "round", diameter: 1.375, length: 6.25, material_grade: "4140 HT", heat_lot: "H-90417" } },
    { wo: "WO-24051", pn: "HP-1180", who: "cutter", machine: "Saw 1", daysAgo: 5, hh: 9, pieces: 45, cut: { shape: "round", diameter: 1.375, length: 6.25, material_grade: "4140 HT", heat_lot: "H-90417" } },
    { wo: "WO-24051", pn: "HP-1181", who: "turner2", machine: "Saw 2", daysAgo: 5, hh: 13, pieces: 60, cut: { shape: "hex", across_flats: 1.75, length: 1.125, material_grade: "1045", heat_lot: "L-5521" } },
    { wo: "WO-24055", pn: "VS-220", who: "cutter", machine: "Saw 1", daysAgo: 3, hh: 8, pieces: 125, cut: { shape: "round", diameter: 0.875, length: 9.5, material_grade: "316 SS", heat_lot: "S-31602" } },
    { wo: "WO-24055", pn: "VS-220", who: "cutter", machine: "Saw 1", daysAgo: 2, hh: 8, pieces: 80, cut: { shape: "round", diameter: 0.875, length: 9.5, material_grade: "316 SS", heat_lot: "S-31602" } },
    { wo: "WO-24062", pn: "BU-075", who: "cutter", machine: "Saw 2", daysAgo: 1, hh: 10, pieces: 20, cut: { shape: "tube", outer_diameter: 2.5, wall: 0.375, length: 1.5, material_grade: "932 bronze" } },
    { wo: "WO-24060", pn: "DC-410", who: "cutter", machine: "Saw 1", daysAgo: 1, hh: 14, pieces: 4, cut: { shape: "round", diameter: 6.75, length: 30, material_grade: "4145H MOD", heat_lot: "H-77002" } },
  ];
  for (const c of cutPlans) {
    const log = must(
      await db
        .from("production_logs")
        .insert({
          organization_id: orgId, department: "cutter", user_id: users[c.who]!, work_order_id: WO[c.wo]!, part_id: P(c.wo, c.pn),
          machine_id: M[c.machine]!, pieces: c.pieces, logged_at: iso(shopTime(c.daysAgo, c.hh, 15)),
        })
        .select("id")
        .single(),
      "cut log",
    );
    must(await db.from("cut_details").insert({ ...c.cut, log_id: log.id, organization_id: orgId, unit: "in" }).select(), "cut details");
  }

  console.log("Tools & setups…");
  const toolRows = must(
    await db
      .from("tools")
      .insert([
        { organization_id: orgId, machine_id: M["Lathe 1"]!, station: "T01", description: "OD rough 80°", holder: "MCLNR 164D", operation: "od_rough", default_insert: "CNMG 432", edges_per_insert: 4, expected_life_pieces: 60 },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, station: "T02", description: "OD finish 55°", holder: "MDJNR 164D", operation: "od_finish", default_insert: "DNMG 431", edges_per_insert: 4, expected_life_pieces: 90 },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, station: "T03", description: "Groove 0.125 wide", holder: "Groove 1in shank", operation: "groove", default_insert: "GIP 3.00", edges_per_insert: 1, expected_life_pieces: 150 },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, station: "T04", description: "OD thread 60°", holder: "SER 1616", operation: "thread", default_insert: "16ER 16UN", edges_per_insert: 3, expected_life_pieces: 120 },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, station: "T06", description: "Part-off", holder: "Blade 26mm", operation: "cut_off", default_insert: "GIP 3.00E", edges_per_insert: 1, expected_life_pieces: 200 },
        { organization_id: orgId, machine_id: M["Lathe 2"]!, station: "T01", description: "OD rough 80°", holder: "MCLNR 164D", operation: "od_rough", default_insert: "CNMG 432", edges_per_insert: 4, expected_life_pieces: 70 },
        { organization_id: orgId, machine_id: M["Lathe 2"]!, station: "T05", description: "Boring bar 0.75", holder: "S12M-SCLCR3", operation: "bore", default_insert: "CCMT 21.51", edges_per_insert: 2, expected_life_pieces: 110 },
      ], { defaultToNull: false })
      .select(),
    "tools",
  );
  const T = (machine: string, station: string) => toolRows.find((t) => t.machine_id === M[machine] && t.station === station)!.id;

  const layout = [
    { station: "T01", tool: "OD rough CNMG 432", offset: "X wear -0.0004" },
    { station: "T02", tool: "OD finish DNMG 431", offset: "Z wear +0.0010" },
    { station: "T03", tool: "Groove 0.125", offset: "" },
    { station: "T04", tool: "3/4-16 UNF thread", offset: "Spring pass x1" },
    { station: "T06", tool: "Part-off", offset: "" },
  ];
  const oldSetup = must(
    await db
      .from("setups")
      .insert({
        organization_id: orgId, part_id: P("WO-24018", "HP-1180"), work_order_id: WO["WO-24018"]!, machine_id: M["Lathe 1"]!,
        part_number: "HP-1180", operation: "OP10", setup_date: iso(shopTime(23, 7)).slice(0, 10), set_up_by: users.turner!,
        started_at: iso(shopTime(23, 7, 10)), ended_at: iso(shopTime(23, 8, 25)), chuck: "8 in 3-jaw hydraulic", jaw_type: "Soft jaws",
        jaw_bore_size: 1.375, tailstock: true, steady_rest: false, stick_out: 5.1, stop_position: "Bar stop at Z-5.100",
        program_name: "O1180", program_revision: "C2", tool_layout: layout, notes: "Bore jaws at 300 psi. Face 0.020 before turning.",
        status: "final",
      })
      .select()
      .single(),
    "old setup",
  );
  const newSetup = must(
    await db
      .from("setups")
      .insert({
        organization_id: orgId, part_id: P("WO-24051", "HP-1180"), work_order_id: WO["WO-24051"]!, machine_id: M["Lathe 1"]!,
        part_number: "HP-1180", operation: "OP10", setup_date: iso(shopTime(4, 7)).slice(0, 10), set_up_by: users.turner!,
        started_at: iso(shopTime(4, 7, 5)), ended_at: iso(shopTime(4, 7, 55)), chuck: "8 in 3-jaw hydraulic", jaw_type: "Soft jaws",
        jaw_bore_size: 1.375, tailstock: true, stick_out: 5.1, stop_position: "Bar stop at Z-5.100", program_name: "O1180",
        program_revision: "C3", tool_layout: layout, notes: "Rev C3: finish pass feed reduced to 0.006 ipr.",
        status: "final", cloned_from_id: oldSetup.id, version: 2,
      })
      .select()
      .single(),
    "new setup",
  );
  must(
    await db
      .from("setups")
      .insert({
        organization_id: orgId, part_id: P("WO-24055", "VS-220"), work_order_id: WO["WO-24055"]!, machine_id: M["Lathe 2"]!,
        part_number: "VS-220", operation: "OP10", setup_date: iso(shopTime(2, 9)).slice(0, 10), set_up_by: users.turner2!,
        started_at: iso(shopTime(2, 9, 0)), ended_at: iso(shopTime(2, 10, 10)), chuck: "10 in 3-jaw", jaw_type: "Hard jaws",
        collet: "", stick_out: 3.25, stop_position: "Bar feeder, stop T10", program_name: "O2200", program_revision: "B",
        tool_layout: [{ station: "T01", tool: "OD rough", offset: "" }, { station: "T05", tool: "Bore 0.75", offset: "X wear +0.0002" }],
        notes: "316: keep coolant concentration up.", status: "final",
      })
      .select(),
    "vs setup",
  );

  // Turning production for HP-1180 on Lathe 1 and VS-220 on Lathe 2, plus insert changes between.
  const turnLogs: { who: string; wo: string; pn: string; machine: string; setup?: string; daysAgo: number; hh: number; pieces: number }[] = [
    { who: "turner", wo: "WO-24018", pn: "HP-1180", machine: "Lathe 1", setup: oldSetup.id, daysAgo: 23, hh: 11, pieces: 20 },
    { who: "turner", wo: "WO-24018", pn: "HP-1180", machine: "Lathe 1", setup: oldSetup.id, daysAgo: 22, hh: 11, pieces: 20 },
    { who: "turner", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 4, hh: 11, pieces: 18 },
    { who: "turner", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 4, hh: 14, pieces: 16 },
    { who: "turner", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 3, hh: 10, pieces: 22 },
    { who: "turner2", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 3, hh: 14, pieces: 14 },
    { who: "turner", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 2, hh: 10, pieces: 21 },
    { who: "turner", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, daysAgo: 1, hh: 10, pieces: 12 },
    { who: "turner2", wo: "WO-24055", pn: "VS-220", machine: "Lathe 2", daysAgo: 2, hh: 13, pieces: 40 },
    { who: "turner2", wo: "WO-24055", pn: "VS-220", machine: "Lathe 2", daysAgo: 1, hh: 9, pieces: 55 },
    { who: "tech", wo: "WO-24062", pn: "BU-075", machine: "Mill 1", daysAgo: 1, hh: 13, pieces: 8 },
  ];
  for (const l of turnLogs) {
    const dept = l.machine.startsWith("Mill") ? "milling" : "turning";
    must(
      await db
        .from("production_logs")
        .insert({
          organization_id: orgId, department: dept, user_id: users[l.who]!, work_order_id: WO[l.wo]!, part_id: P(l.wo, l.pn),
          machine_id: M[l.machine]!, setup_id: l.setup ?? null, pieces: l.pieces, logged_at: iso(shopTime(l.daysAgo, l.hh, 30)),
        })
        .select(),
      "turn log",
    );
  }

  const changes: Database["public"]["Tables"]["insert_changes"]["Insert"][] = [
    { tool_id: T("Lathe 1", "T01"), daysAgo: 23.9, edge: 1, kind: "new_insert", reason: "planned", who: "turner" },
    { tool_id: T("Lathe 1", "T01"), daysAgo: 4.9, edge: 2, kind: "index", reason: "worn", who: "turner" },
    { tool_id: T("Lathe 1", "T01"), daysAgo: 2.9, edge: 3, kind: "index", reason: "chipped", who: "turner2" },
    { tool_id: T("Lathe 1", "T02"), daysAgo: 23.9, edge: 1, kind: "new_insert", reason: "planned", who: "turner" },
    { tool_id: T("Lathe 1", "T02"), daysAgo: 3.2, edge: 2, kind: "index", reason: "tolerance_drift", who: "turner" },
    { tool_id: T("Lathe 1", "T04"), daysAgo: 4.95, edge: 1, kind: "new_insert", reason: "planned", who: "turner" },
    { tool_id: T("Lathe 2", "T01"), daysAgo: 2.6, edge: 1, kind: "new_insert", reason: "planned", who: "turner2" },
    { tool_id: T("Lathe 2", "T05"), daysAgo: 2.6, edge: 1, kind: "new_insert", reason: "planned", who: "turner2" },
  ].map((c) => {
    const tool = toolRows.find((t) => t.id === c.tool_id)!;
    return {
      organization_id: orgId, tool_id: c.tool_id, machine_id: tool.machine_id, changed_by: users[c.who]!,
      changed_at: iso(now - c.daysAgo * 24 * HOUR), kind: c.kind as "new_insert" | "index",
      insert_designation: tool.default_insert ?? "Insert", grade: tool.operation === "thread" ? "VP15TF" : "GC4325",
      nose_radius: tool.operation === "od_finish" ? 0.0156 : tool.operation === "od_rough" ? 0.0313 : null,
      edge_number: c.edge, edges_total: tool.edges_per_insert, reason: c.reason as "planned",
      work_order_id: c.daysAgo > 10 ? WO["WO-24018"]! : tool.machine_id === M["Lathe 2"] ? WO["WO-24055"]! : WO["WO-24051"]!,
    };
  });
  must(await db.from("insert_changes").insert(changes, { defaultToNull: false }).select(), "insert changes");

  console.log("Shims…");
  must(
    await db
      .from("shim_logs")
      .insert([
        { organization_id: orgId, machine_id: M["Lathe 1"]!, tool_id: T("Lathe 1", "T06"), setup_id: oldSetup.id, work_order_id: WO["WO-24018"]!, part_id: P("WO-24018", "HP-1180"), location: "center_height", items: [{ thickness: 0.005, quantity: 1 }, { thickness: 0.002, quantity: 2 }], reason: "Part-off leaving pip", recorded_by: users.turner!, recorded_at: iso(shopTime(23, 8)) },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, tool_id: T("Lathe 1", "T06"), setup_id: newSetup.id, work_order_id: WO["WO-24051"]!, part_id: P("WO-24051", "HP-1180"), location: "center_height", items: [{ thickness: 0.005, quantity: 1 }, { thickness: 0.002, quantity: 2 }], reason: "Repeat of last setup", recorded_by: users.turner!, recorded_at: iso(shopTime(4, 7, 40)) },
        { organization_id: orgId, machine_id: M["Lathe 2"]!, tool_id: T("Lathe 2", "T05"), work_order_id: WO["WO-24055"]!, part_id: P("WO-24055", "VS-220"), location: "tool_height", items: [{ thickness: 0.003, quantity: 1 }], reason: "Bar below center", recorded_by: users.turner2!, recorded_at: iso(shopTime(2, 9, 50)) },
      ], { defaultToNull: false })
      .select(),
    "shims",
  );

  console.log("Inspection plans & records…");
  const chars = must(
    await db
      .from("inspection_characteristics")
      .insert([
        { organization_id: orgId, part_number: "HP-1180", balloon: "1", name: "Rod OD", nominal: 1.25, lower_tol: -0.0005, upper_tol: 0, instrument: "micrometer", is_first_run: true, is_tight_tolerance: true, check_every_n: 10, sort_order: 1 },
        { organization_id: orgId, part_number: "HP-1180", balloon: "2", name: "Overall length", nominal: 6.0, lower_tol: -0.005, upper_tol: 0.005, instrument: "caliper", is_first_run: true, sort_order: 2 },
        { organization_id: orgId, part_number: "HP-1180", balloon: "3", name: "Groove diameter", nominal: 1.062, lower_tol: -0.002, upper_tol: 0.002, instrument: "caliper", is_first_run: true, is_tight_tolerance: true, check_every_n: 20, sort_order: 3 },
        { organization_id: orgId, part_number: "HP-1180", balloon: "4", name: "Thread pitch dia. (3/4-16 UNF)", nominal: 0.7094, lower_tol: -0.0026, upper_tol: 0, instrument: "thread micrometer", is_first_run: true, sort_order: 4 },
        { organization_id: orgId, part_number: "VS-220", balloon: "1", name: "Stem OD", nominal: 0.75, lower_tol: -0.001, upper_tol: 0.001, instrument: "micrometer", is_first_run: true, is_tight_tolerance: true, check_every_n: 25, sort_order: 1 },
        { organization_id: orgId, part_number: "VS-220", balloon: "2", name: "Bore ID", nominal: 0.375, lower_tol: 0, upper_tol: 0.0015, instrument: "bore gauge", is_first_run: true, is_tight_tolerance: true, check_every_n: 25, sort_order: 2 },
      ], { defaultToNull: false })
      .select(),
    "chars",
  );
  const C = (pn: string, name: string) => chars.find((c) => c.part_number === pn && c.name.startsWith(name))!.id;

  async function inspect(opts: {
    type: "first_run" | "tight_tolerance"; wo: string; pn: string; machine: string; setup?: string; who: string; piece: number;
    at: number; values: [string, number, string?][]; approve?: string; ack?: string;
  }) {
    const rec = must(
      await db
        .from("inspection_records")
        .insert({
          organization_id: orgId, type: opts.type, work_order_id: WO[opts.wo]!, part_id: P(opts.wo, opts.pn), machine_id: M[opts.machine]!,
          setup_id: opts.setup ?? null, inspected_by: users[opts.who]!, inspected_at: iso(opts.at), piece_number: opts.piece,
        })
        .select("id")
        .single(),
      "record",
    );
    const ms = must(
      await db
        .from("inspection_measurements")
        .insert(opts.values.map(([n, v, note]) => ({ organization_id: orgId, record_id: rec.id, characteristic_id: C(opts.pn, n), measured: v, note: note ?? null })), { defaultToNull: false })
        .select(),
      "measurements",
    );
    if (opts.ack) {
      for (const m of ms.filter((x) => x.result === "fail")) {
        await db.from("inspection_measurements").update({ acknowledged_by: users[opts.ack]!, acknowledged_at: iso(opts.at + HOUR / 2) }).eq("id", m.id);
      }
    }
    if (opts.approve) {
      await db.from("inspection_records").update({ approved_by: users[opts.approve]!, approved_at: iso(opts.at + HOUR) }).eq("id", rec.id);
    }
  }
  await inspect({ type: "first_run", wo: "WO-24018", pn: "HP-1180", machine: "Lathe 1", setup: oldSetup.id, who: "turner", piece: 1, at: shopTime(23, 8, 40),
    values: [["Rod OD", 1.2497], ["Overall length", 6.001], ["Groove", 1.0615], ["Thread", 0.7081]], approve: "supervisor" });
  await inspect({ type: "first_run", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, who: "turner", piece: 1, at: shopTime(4, 8, 5),
    values: [["Rod OD", 1.2498], ["Overall length", 5.999], ["Groove", 1.062], ["Thread", 0.7085]], approve: "supervisor" });
  const drift = [1.2498, 1.2497, 1.2497, 1.2496, 1.2496, 1.2495, 1.24945];
  for (let i = 0; i < drift.length; i++) {
    const v = drift[i]!;
    await inspect({
      type: "tight_tolerance", wo: "WO-24051", pn: "HP-1180", machine: "Lathe 1", setup: newSetup.id, who: i % 3 === 2 ? "turner2" : "turner",
      piece: 10 * (i + 1), at: shopTime(4 - Math.floor(i / 2), 10 + (i % 2) * 3),
      values: [["Rod OD", v, v < 1.2495 ? "Undersize by 0.00005. Indexed T02, re-measured next piece OK." : undefined], ["Groove", 1.0621 - i * 0.0001]],
      ack: v < 1.2495 ? "supervisor" : undefined,
    });
  }
  await inspect({ type: "first_run", wo: "WO-24055", pn: "VS-220", machine: "Lathe 2", who: "turner2", piece: 1, at: shopTime(2, 10, 30),
    values: [["Stem OD", 0.7502], ["Bore ID", 0.3758]] });

  console.log("Time entries…");
  const workers = ["cutter", "turner", "turner2", "tech", "supervisor"];
  const entries: Database["public"]["Tables"]["time_entries"]["Insert"][] = [];
  const device = (who: string) => `seed-device-${who}`;
  for (let d = 13; d >= 1; d--) {
    if (!weekday(d)) continue;
    for (const who of workers) {
      const pIn = jitter(40);
      const pOut = jitter(40);
      const inAt = shopTime(d, 6, 45 + Math.floor(Math.random() * 20));
      const outAt = shopTime(d, 15, 20 + Math.floor(Math.random() * 25));
      entries.push({
        organization_id: orgId, user_id: users[who]!, site_id: site.id, status: "closed",
        clock_in_at: iso(inAt), clock_out_at: iso(outAt),
        in_lat: pIn.lat, in_lng: pIn.lng, in_accuracy_m: 8 + Math.round(Math.random() * 20), in_altitude: 702 + Math.random() * 4, in_distance_m: 20 + Math.random() * 30,
        in_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", in_device_hash: device(who),
        out_site_id: site.id, out_lat: pOut.lat, out_lng: pOut.lng, out_accuracy_m: 10 + Math.round(Math.random() * 20), out_altitude: 703, out_distance_m: 25,
        out_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", out_device_hash: device(who),
      });
    }
  }
  // A flagged entry from an unregistered device with suspicious accuracy, awaiting review.
  const fIn = shopTime(1, 6, 58);
  entries.push({
    organization_id: orgId, user_id: users.turner2!, site_id: site.id, status: "needs_review", clock_in_at: iso(fIn - 7 * 24 * HOUR),
    clock_out_at: iso(fIn - 7 * 24 * HOUR + 8.4 * HOUR), in_lat: SHOP.lat, in_lng: SHOP.lng, in_accuracy_m: 1, in_distance_m: 0,
    in_user_agent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile", in_device_hash: "seed-device-unknown",
    flags: ["new_device", "perfect_accuracy", "missing_sensor_fields"], out_site_id: site.id, out_lat: SHOP.lat, out_lng: SHOP.lng,
    out_accuracy_m: 1, out_distance_m: 0,
  });
  // Currently clocked in today.
  for (const who of ["turner", "cutter"]) {
    const p = jitter(30);
    entries.push({
      organization_id: orgId, user_id: users[who]!, site_id: site.id, status: "open", clock_in_at: iso(Math.min(now - HOUR, shopTime(0, 6, 52))),
      in_lat: p.lat, in_lng: p.lng, in_accuracy_m: 12, in_altitude: 703, in_distance_m: 30,
      in_user_agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148", in_device_hash: device(who),
    });
  }
  must(await db.from("time_entries").insert(entries, { defaultToNull: false }).select("id"), "time entries");
  must(
    await db
      .from("user_devices")
      .insert(workers.map((w) => ({ organization_id: orgId, user_id: users[w]!, device_hash: device(w), user_agent: "Seeded iPhone" })))
      .select(),
    "devices",
  );

  console.log("Maintenance…");
  must(
    await db
      .from("maintenance_logs")
      .insert([
        { organization_id: orgId, machine_id: M["Lathe 3"]!, performed_on: iso(now - 1 * 24 * HOUR).slice(0, 10), type: "repair", description: "Turret indexing fault (alarm 1023). Replaced clamp proximity switch; awaiting coupling part.", technician_id: users.tech!, downtime_minutes: 300 },
        { organization_id: orgId, machine_id: M["Lathe 1"]!, performed_on: iso(now - 6 * 24 * HOUR).slice(0, 10), type: "lubrication", description: "Way lube topped up, chuck greased, coolant concentration 7%.", technician_id: users.tech!, downtime_minutes: 20 },
        { organization_id: orgId, machine_id: M["Saw 1"]!, performed_on: iso(now - 9 * 24 * HOUR).slice(0, 10), type: "scheduled", description: "Blade change (1-1/4 x 0.042, 4/6 TPI). Checked blade tracking and guides.", technician_id: users.tech!, downtime_minutes: 45 },
        { organization_id: orgId, machine_id: M["Mill 1"]!, performed_on: iso(now - 12 * 24 * HOUR).slice(0, 10), type: "inspection", description: "Quarterly inspection. Spindle runout 0.0002 TIR. Way covers OK.", technician_id: users.tech!, downtime_minutes: 60 },
      ], { defaultToNull: false })
      .select(),
    "maintenance",
  );

  console.log("\nDone. Demo accounts (password: %s):", DEMO_PASSWORD);
  for (const p of PEOPLE) console.log(`  ${p.role.padEnd(10)} ${p.key}@${DEMO_DOMAIN}  (${p.name})`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
