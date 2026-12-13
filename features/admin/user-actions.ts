"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { assignableRoles } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { emailSchema, passwordSchema } from "@/lib/validation/auth";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";

const roleEnum = z.enum(["operator", "supervisor", "admin", "owner"]);

const inviteSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("invite"),
    email: emailSchema,
    fullName: z.string().trim().min(2, "Enter a name.").max(120),
    jobTitle: z.string().trim().max(60).optional(),
    role: roleEnum,
    departments: z.array(z.string()).max(20),
  }),
  z.object({
    mode: z.literal("create"),
    email: emailSchema,
    fullName: z.string().trim().min(2, "Enter a name.").max(120),
    jobTitle: z.string().trim().max(60).optional(),
    role: roleEnum,
    departments: z.array(z.string()).max(20),
    tempPassword: passwordSchema,
  }),
]);

export async function inviteUser(input: unknown): Promise<ActionResult> {
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const v = parsed.data;
  if (!assignableRoles(ctx.role).includes(v.role)) return fail("You cannot assign that role.");

  const admin = createAdminClient();
  let userId: string | null = null;

  // Existing account (e.g. a member of another organization)? Reuse it.
  const { data: existing } = await admin.from("profiles").select("id").eq("email", v.email).maybeSingle();
  if (existing) {
    userId = existing.id;
  } else if (v.mode === "invite") {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(v.email, {
      data: { full_name: v.fullName },
      redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password%3Fwelcome%3D1`,
    });
    if (error || !data.user) {
      if (error?.status === 429) return fail("Too many invitation emails were sent recently. Try again later or create the user with a temporary password.");
      return fail("Could not send the invitation. Check the email address.");
    }
    userId = data.user.id;
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: v.email,
      password: v.tempPassword,
      email_confirm: true,
      user_metadata: { full_name: v.fullName },
    });
    if (error || !data.user) return fail(error?.code === "weak_password" ? "That temporary password is too weak." : "Could not create the user.");
    userId = data.user.id;
  }

  // Membership through the admin's own session: RLS + owner guard apply.
  const { data: membership, error: mErr } = await ctx.supabase
    .from("memberships")
    .insert({ organization_id: ctx.org.id, user_id: userId, role: v.role, job_title: v.jobTitle || null, invited_at: new Date().toISOString(), created_by: ctx.userId })
    .select("id")
    .single();
  if (mErr || !membership) {
    return fail(mErr?.code === "23505" ? "That person is already a member of this organization." : friendlyDbError(mErr));
  }
  if (v.departments.length) {
    const { error: dErr } = await ctx.supabase
      .from("membership_departments")
      .insert(v.departments.map((d) => ({ organization_id: ctx.org.id, membership_id: membership.id, department: d })));
    if (dErr) return fail(friendlyDbError(dErr));
  }
  revalidatePath("/admin/users");
  return ok(undefined, v.mode === "invite" && !existing ? `Invitation sent to ${v.email}.` : `${v.fullName} was added.`);
}

const updateSchema = z.object({
  membershipId: z.string().uuid(),
  role: roleEnum,
  jobTitle: z.string().trim().max(60).optional(),
  active: z.boolean(),
  departments: z.array(z.string()).max(20),
});

export async function updateMember(input: unknown): Promise<ActionResult> {
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return fail("Check the form.");
  const ctx = await requireSession("admin");
  const v = parsed.data;
  if (v.membershipId === ctx.membershipId && (!v.active || v.role !== ctx.role)) {
    return fail("You cannot change your own role or deactivate yourself. Ask another admin.");
  }
  const { error } = await ctx.supabase
    .from("memberships")
    .update({ role: v.role, active: v.active, job_title: v.jobTitle || null })
    .eq("id", v.membershipId)
    .eq("organization_id", ctx.org.id);
  if (error) return fail(friendlyDbError(error));
  const { error: delErr } = await ctx.supabase.from("membership_departments").delete().eq("membership_id", v.membershipId);
  if (delErr) return fail(friendlyDbError(delErr));
  if (v.departments.length) {
    const { error: insErr } = await ctx.supabase
      .from("membership_departments")
      .insert(v.departments.map((d) => ({ organization_id: ctx.org.id, membership_id: v.membershipId, department: d })));
    if (insErr) return fail(friendlyDbError(insErr));
  }
  revalidatePath("/admin/users");
  return ok(undefined, v.active ? "Member updated." : "Access removed. It takes effect immediately.");
}

const tempPasswordSchema = z.object({
  membershipId: z.string().uuid(),
  password: passwordSchema,
});

/**
 * Give someone a new temporary password without email (for when they forget theirs).
 * Admins and the owner only; only the owner can reset an owner; never yourself.
 * Recorded in the audit log (who and when, never the password).
 */
export async function setTemporaryPassword(input: unknown): Promise<ActionResult> {
  const parsed = tempPasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Check the form.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const { membershipId, password } = parsed.data;
  if (membershipId === ctx.membershipId) {
    return fail("To change your own password, use Account in the top-right menu.");
  }
  const { data: m, error } = await ctx.supabase
    .from("memberships")
    .select("id, user_id, role")
    .eq("id", membershipId)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (error) return fail(friendlyDbError(error));
  if (!m) return fail("That person isn't in your organization.");
  if (m.role === "owner" && ctx.role !== "owner") return fail("Only the owner can reset the owner's password.");

  const admin = createAdminClient();
  const { error: authErr } = await admin.auth.admin.updateUserById(m.user_id, { password });
  if (authErr) return fail("Couldn't set the password. Try a different one.");
  await admin.from("audit_log").insert({
    organization_id: ctx.org.id,
    table_name: "memberships",
    row_id: m.id,
    action: "UPDATE",
    actor_id: ctx.userId,
    reason: "Temporary password set by an admin",
    changed_fields: ["password"],
  });
  return ok(undefined, "Temporary password set. Give it to them in person; they can change it under Account.");
}
