/**
 * Real starting data for CSR Machine Inc. on a HOSTED (or any) project:
 * the two bays, the saws and lathes, work order WO-1539, and the staff
 * (everyone except the owner, who is created by the website's first-run setup).
 * Staff get the temporary password in scripts/staff.ts.
 * No demo people, no fake history, no invented inspection specs.
 *
 * Run it AFTER the website's first-run setup has created the organization:
 *
 *   npm run setup:shop -- .env.hosted
 *
 * The env file needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for
 * the project you want to fill. Safe to run more than once: anything that
 * already exists (by name / number) is left alone.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { existsSync } from "node:fs";
import type { Database } from "../lib/database.types";
import { STAFF, TEMP_PASSWORD } from "./staff";

const envFile = process.argv[2] ?? ".env.local";
if (!existsSync(envFile)) {
  console.error(`Env file not found: ${envFile}`);
  process.exit(1);
}
config({ path: envFile, override: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error(`${envFile} needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.`);
  process.exit(1);
}
const db = createClient<Database>(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

type MachineRow = { department: string; name: string; machine_type: string; status: "active" | "retired" };

const SITES = [
  { name: "Lathe Bay", lat: 51.65106600144373, lng: -113.87798299312846, side: 70 },
  { name: "Milling Bay", lat: 51.65052607696651, lng: -113.87791535517614, side: 35 },
];

const MACHINES: MachineRow[] = [
  { department: "saw", name: "Saw 1", machine_type: "Hyd-Mech SA23", status: "active" },
  { department: "saw", name: "Saw 2", machine_type: "Hyd-Mech SA23", status: "active" },
  ...(
    [
      ["L1", "Captain L370"], ["L2", "Captain L370"], ["L3", "Cadet"], ["L4", "LB4000 EX"], ["L5", "LB4000 EX"],
      ["L6", "Captain L470"], ["L7", "Captain L470"], ["L8", "Captain L370"], ["L9", "Captain L370"], ["L10", "Captain L470"],
      ["L11", "Captain L470"], ["L12", "Cadet L1420"], ["L13", "Cadet Twin Turret"], ["L14", "Crown"], ["L15", "LB35 Longbed"],
      ["L16", "LB35 Shortbed"], ["L17", "Captain L370"], ["L18", "Crown L1060"], ["L19", "Cadet Longbed"], ["L20", "Crown"],
      ["L21", "Cadet L1420"], ["Manual Lathe", "Manual lathe"],
    ] as const
  ).map(([name, model]) => ({ department: "turning", name, machine_type: model, status: name === "L19" ? "retired" : "active" }) as MachineRow),
];

async function main() {
  console.log(`Project: ${url}`);
  const { data: orgs, error: orgErr } = await db.from("organizations").select("id, name");
  if (orgErr) throw new Error(`Could not read organizations: ${orgErr.message}`);
  if (!orgs || orgs.length === 0) {
    throw new Error("No organization yet. Open the website first and complete 'Set up your shop', then run this again.");
  }
  if (orgs.length > 1) throw new Error(`Found ${orgs.length} organizations; this script expects exactly one.`);
  const org = orgs[0]!;
  console.log(`Organization: ${org.name}`);

  // Sites (north-up squares; radius_m = half the side).
  const { data: existingSites } = await db.from("sites").select("name").eq("organization_id", org.id);
  const siteNames = new Set((existingSites ?? []).map((s) => s.name));
  for (const s of SITES) {
    if (siteNames.has(s.name)) {
      console.log(`  site ${s.name}: already there`);
      continue;
    }
    const { error } = await db.from("sites").insert({ organization_id: org.id, name: s.name, lat: s.lat, lng: s.lng, radius_m: s.side / 2, shape: "square" });
    if (error) throw new Error(`site ${s.name}: ${error.message}`);
    console.log(`  site ${s.name}: added (${s.side} x ${s.side} m)`);
  }

  // Machines.
  const { data: existingMachines } = await db.from("machines").select("name").eq("organization_id", org.id);
  const machineNames = new Set((existingMachines ?? []).map((m) => m.name));
  const missing = MACHINES.filter((m) => !machineNames.has(m.name));
  if (missing.length) {
    const { error } = await db.from("machines").insert(missing.map((m) => ({ ...m, organization_id: org.id })));
    if (error) throw new Error(`machines: ${error.message}`);
  }
  console.log(`  machines: ${missing.length} added, ${MACHINES.length - missing.length} already there`);

  // Work order WO-1539.
  const { data: wo } = await db.from("work_orders").select("id, po_number").eq("organization_id", org.id).eq("number", "WO-1539").maybeSingle();
  let woId = wo?.id;
  if (!woId) {
    const { data, error } = await db
      .from("work_orders")
      .insert({ organization_id: org.id, number: "WO-1539", customer: "Tryton Tool Services", po_number: "M016328-01", status: "in_progress", quantity_ordered: 100 })
      .select("id")
      .single();
    if (error || !data) throw new Error(`work order: ${error?.message}`);
    woId = data.id;
    console.log("  work order WO-1539: added");
  } else {
    console.log("  work order WO-1539: already there");
    if (!wo?.po_number) {
      // M016328-01 is the PO (part order) number, not the drawing part number.
      await db.from("work_orders").update({ po_number: "M016328-01" }).eq("id", woId);
      console.log("  work order WO-1539: PO # set to M016328-01");
    }
  }
  const { data: part } = await db.from("parts").select("id").eq("organization_id", org.id).eq("work_order_id", woId).eq("part_number", "M016328-01").maybeSingle();
  if (!part) {
    const { error } = await db
      .from("parts")
      .insert({ organization_id: org.id, work_order_id: woId, name: "Top Sub", part_number: "M016328-01", operations: ["OP1", "OP2"] });
    if (error) throw new Error(`part: ${error.message}`);
    console.log("  part Top Sub (M016328-01, OP1/OP2): added");
  } else {
    console.log("  part Top Sub: already there");
  }

  // Staff (not the owner: that account is created by first-run setup).
  const { data: profiles } = await db.from("profiles").select("id, email");
  const byEmail = new Map((profiles ?? []).map((p) => [p.email.toLowerCase(), p.id]));
  const { data: memberships } = await db.from("memberships").select("user_id").eq("organization_id", org.id);
  const members = new Set((memberships ?? []).map((m) => m.user_id));
  let created = 0;
  for (const p of STAFF.filter((x) => x.role !== "owner")) {
    let userId = byEmail.get(p.email);
    if (!userId) {
      const { data, error } = await db.auth.admin.createUser({ email: p.email, password: TEMP_PASSWORD, email_confirm: true, user_metadata: { full_name: p.name } });
      if (error || !data.user) throw new Error(`user ${p.email}: ${error?.message}`);
      userId = data.user.id;
      created++;
    }
    if (members.has(userId)) continue;
    const { data: m, error: mErr } = await db
      .from("memberships")
      .insert({ organization_id: org.id, user_id: userId, role: p.role, job_title: p.title })
      .select("id")
      .single();
    if (mErr || !m) throw new Error(`membership ${p.email}: ${mErr?.message}`);
    if (p.departments.length) {
      const { error } = await db.from("membership_departments").insert(p.departments.map((d) => ({ organization_id: org.id, membership_id: m.id, department: d })));
      if (error) throw new Error(`departments ${p.email}: ${error.message}`);
    }
    await db.from("profiles").update({ full_name: p.name, last_org_id: org.id }).eq("id", userId);
  }
  console.log(`  staff: ${created} sign-ins created (password: ${TEMP_PASSWORD})`);
  for (const p of STAFF.filter((x) => x.role !== "owner")) console.log(`    ${p.name.padEnd(18)} ${p.role.padEnd(10)} ${p.email}`);

  console.log("\nDone. Ask everyone to change their password under Account after first sign-in.");
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
