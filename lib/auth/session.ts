import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient, type ServerClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";
import { atLeast, type AppRole } from "@/lib/auth/roles";
import { CHECKLIST_ONLY, HOME_PATH } from "@/lib/features";

type Tables = Database["public"]["Tables"];
export type Profile = Tables["profiles"]["Row"];
export type Organization = Tables["organizations"]["Row"];
export type OrgSettings = Tables["org_settings"]["Row"];
export type Department = Tables["departments"]["Row"];

export interface SessionContext {
  supabase: ServerClient;
  userId: string;
  email: string;
  profile: Profile;
  org: Organization;
  role: AppRole;
  membershipId: string;
  settings: OrgSettings;
  /** Enabled departments in the organization, in display order. */
  departments: Department[];
  /** Department keys this user works in (admins: all). */
  myDepartments: string[];
  organizations: { id: string; name: string }[];
}

export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("memberships")
      .select("id, role, organization_id, organizations(id, name, slug, created_at), membership_departments(department)")
      .eq("user_id", user.id)
      .eq("active", true),
  ]);
  if (!profile || !memberships || memberships.length === 0) return null;

  const membership = memberships.find((m) => m.organization_id === profile.last_org_id) ?? memberships[0]!;
  const org = membership.organizations;
  if (!org) return null;

  const [{ data: settings }, { data: departments }] = await Promise.all([
    supabase.from("org_settings").select("*").eq("organization_id", org.id).single(),
    supabase.from("departments").select("*").eq("organization_id", org.id).eq("enabled", true).order("sort_order"),
  ]);
  if (!settings) return null;

  const allKeys = (departments ?? []).map((d) => d.key);
  const myDepartments = atLeast(membership.role, "admin")
    ? allKeys
    : membership.membership_departments.map((d) => d.department).filter((k) => allKeys.includes(k));

  return {
    supabase,
    userId: user.id,
    email: user.email ?? profile.email,
    profile,
    org,
    role: membership.role,
    membershipId: membership.id,
    settings,
    departments: departments ?? [],
    myDepartments,
    organizations: memberships.flatMap((m) => (m.organizations ? [{ id: m.organizations.id, name: m.organizations.name }] : [])),
  };
});

/** Use in every protected page/layout and server action. */
export async function requireSession(minRole: AppRole = "operator"): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    redirect(user ? "/no-access" : "/");
  }
  if (!atLeast(ctx.role, minRole)) {
    redirect(CHECKLIST_ONLY ? HOME_PATH : "/dashboard?denied=1");
  }
  return ctx;
}
