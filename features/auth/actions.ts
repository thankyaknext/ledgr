"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { clientIp, sha256 } from "@/lib/server/request";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { forgotSchema, resetSchema, safeNext, setupSchema, signInSchema } from "@/lib/validation/auth";

const GENERIC_SIGNIN_ERROR = "That email and password do not match. Check them and try again, or reset your password.";

function lockoutMessage(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Too many failed attempts. For your security, sign-in is paused for about ${minutes} minute${minutes === 1 ? "" : "s"}. You can reset your password instead.`;
}

export async function signIn(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const { email, password, next } = parsed.data;

  const admin = createAdminClient();
  const keyHash = sha256(email);
  const ip = await clientIp();

  const { data: lockSeconds } = await admin.rpc("auth_lockout_seconds", { p_key_hash: keyHash });
  if ((lockSeconds ?? 0) > 0) return fail(lockoutMessage(lockSeconds ?? 0));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.status === 429 || error.code === "over_request_rate_limit") {
      return fail("Too many sign-in attempts from this network. Wait a few minutes and try again.");
    }
    if (error.code === "email_not_confirmed") {
      return fail("Your invitation has not been accepted yet. Open the invitation email and set a password first.");
    }
    if (error.status && error.status >= 500) {
      return fail("Sign-in is temporarily unavailable. Try again in a moment.");
    }
    await admin.rpc("record_auth_failure", { p_key_hash: keyHash, p_ip: ip as unknown as string });
    const { data: after } = await admin.rpc("auth_lockout_seconds", { p_key_hash: keyHash });
    return fail((after ?? 0) > 0 ? lockoutMessage(after ?? 0) : GENERIC_SIGNIN_ERROR);
  }
  await admin.rpc("clear_auth_failures", { p_key_hash: keyHash });
  return ok({ redirectTo: safeNext(next) });
}

export async function requestPasswordReset(input: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error && (error.status === 429 || error.code === "over_email_send_rate_limit")) {
    return fail("Too many reset requests. Wait a few minutes before trying again.");
  }
  // Same answer whether or not the account exists.
  return ok(undefined, "If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.");
}

export async function updatePassword(input: unknown): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Your reset link has expired. Request a new one.");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return fail("Choose a password different from your current one.");
    if (error.code === "weak_password") return fail("That password is too easy to guess. Try a longer one.");
    return fail("Could not update your password. Request a new reset link and try again.");
  }
  return ok(undefined, "Password updated.");
}

/** Is first-run setup still available? (no organization exists yet) */
export async function setupAvailable(): Promise<boolean> {
  const admin = createAdminClient();
  const { count } = await admin.from("organizations").select("id", { count: "exact", head: true });
  return (count ?? 0) === 0;
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return base.length >= 2 ? base : `shop-${Math.random().toString(36).slice(2, 8)}`;
}

export async function completeSetup(input: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = setupSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  if (!(await setupAvailable())) return fail("Setup has already been completed. Sign in instead.");

  const { orgName, fullName, email, password } = parsed.data;
  const admin = createAdminClient();
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    if (createError?.code === "email_exists") return fail("An account with that email already exists.");
    if (createError?.code === "weak_password") return fail("That password is too easy to guess. Try a longer one.");
    return fail("Could not create your account. Try again.");
  }
  const { error: bootError } = await admin.rpc("bootstrap_organization", {
    p_user_id: created.user.id,
    p_org_name: orgName,
    p_slug: slugify(orgName),
    p_full_name: fullName,
  });
  if (bootError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return fail(bootError.code === "P0001" ? "Setup has already been completed. Sign in instead." : "Could not create your organization. Try again.");
  }
  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password });
  return ok({ redirectTo: "/admin/sites?welcome=1" });
}

export async function signOutAndGoHome(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
